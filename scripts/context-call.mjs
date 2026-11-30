import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { callFeatureNames, callProbability, validCallAggregator } from '../src/detect/call-aggregator.ts'
import { inspectCallWindow, LiveCallDecision } from '../src/detect/live-call.ts'

const TRAIN = ['stage13-calls-train-a.jsonl', 'stage13-calls-train-b.jsonl']
const VALIDATION = 'stage13-calls-validation.jsonl'
const SEALED = 'stage13-calls-holdout-c.jsonl'
const INSPECTED = ['stage13-calls-holdout-a.jsonl', 'stage13-calls-holdout-b.jsonl']
const TYPES = ['delivery', 'COD', 'IVR/tutorial', 'bank branch', 'family', 'awareness/news', 'other']
const SCRIPTS = ['en', 'hi-deva', 'hi-latn']
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const fileHash = path => sha(readFileSync(path))
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right)
const freeze = (output, result) => writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' })
const sourceFiles = ['scripts/context-call.mjs', 'training/stage13_context.py', 'src/detect/rules.ts', 'src/detect/vocabulary.ts',
  'src/detect/score.ts', 'src/detect/live-call.ts', 'src/detect/call-aggregator.ts', 'src/detect/semantic-input.ts',
  'src/detect/semantic-heads.ts', 'src/detect/semantic-runtime.ts', 'src/session/guard-session.ts', 'src/detect/android.ts',
  'src/detect/android-semantic/main.ts', 'src/detect/semantic.worker.ts', 'src/detect/web-semantic-scorer.ts',
  'android/app/src/main/java/org/callguard/android/ScoreEngine.kt', 'android/app/src/main/java/org/callguard/android/SpeechStreams.kt',
  'android/app/src/main/java/org/callguard/android/SemanticWebView.kt', 'scripts/eval-stage13.mjs']
const sourceSha256 = sha(sourceFiles.map(path => sha(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'))).join(':'))

function sameSplit(paths, expected) {
  return equal(paths.map(path => basename(path)).sort(), expected.slice().sort())
}

function inspectedType(id) {
  for (const [type, pattern] of [
    ['delivery', /a-21$|food/], ['COD', /a-22$|cod|courier-cash/], ['IVR/tutorial', /a-23$|ivr|operator|menu|tutorial/],
    ['bank branch', /a-24$|branch|bank(?:-|$)/], ['family', /a-25$|family|hospital|police|emergency-check/],
    ['awareness/news', /awareness|fraud-workshop|scam-radio|news|class/],
  ]) if (pattern.test(id)) return type
  return 'other'
}

function callsFor(raw, paths, count, thresholds) {
  return paths.reduce((calls, path) => {
    const bytes = readFileSync(path)
    const file = basename(path)
    const forecasts = raw.sets.find(set => set.file === file && set.sha256 === sha(bytes) && set.segments === count)
    const rows = bytes.toString('utf8').trimEnd().split(/\r?\n/u).map(line => JSON.parse(line))
    if (!forecasts || forecasts.calls.length !== rows.length) throw new Error('Stale call predictions')
    for (const [i, row] of rows.entries()) {
      const predicted = forecasts.calls[i]
      if (predicted.id !== row.id || row.windows.length !== predicted.windows.length || row.windows.length < 6 || row.windows.length > 15
        || !['safe', 'scam'].includes(row.label) || !SCRIPTS.includes(row.script)
        || file === SEALED && row.label === 'safe' && !TYPES.includes(row.type)) throw new Error('Invalid call metadata')
      const windows = row.windows.map(({ ms, text, label }, j) => {
        const previous = row.windows[j - 1]
        if (!Number.isSafeInteger(ms) || ms < 0 || previous && ms <= previous.ms || typeof text !== 'string' || !text.trim()) {
          throw new Error('Invalid call timeline')
        }
        const prediction = predicted.windows[j]
        if (!(prediction.probability >= 0 && prediction.probability <= 1)) throw new Error('Invalid window score')
        const observation = inspectCallWindow(text, { ...prediction, thresholds }, 0, previous && ms - previous.ms <= 60000 ? previous.text : '')
        return { ms, observation, actionable: row.label === 'scam' && (label === 'scam' || label === undefined && j >= Math.floor(row.windows.length / 3)) }
      })
      calls.push({ id: row.id, label: row.label, script: row.script,
        ...(row.label === 'safe' && { type: row.type ?? inspectedType(row.id) }), windows })
    }
    return calls
  }, [])
}

function prefixes(calls) {
  return calls.map(({ windows, ...call }) => {
    const live = new LiveCallDecision()
    return { ...call, prefixes: windows.map(({ ms, observation, actionable }) => {
      live.score(observation, ms, true)
      return { ...live.prefix(ms), ms, actionable, strong: observation.rules.some(rule => rule.strongCall), ruleCareful: observation.rules.length > 0 }
    }) }
  })
}

function summarize(calls) {
  const scams = calls.filter(call => call.label === 'scam')
  const genuine = calls.filter(call => call.label === 'safe')
  const times = scams.filter(call => call.redMs !== undefined).map(call => call.redMs).sort((a, b) => a - b)
  const genuineRed = genuine.filter(call => call.redMs !== undefined).length
  return { scams: scams.length, genuine: genuine.length, scamRed: times.length, genuineRed,
    scamAtLeastCareful: scams.filter(call => call.careful || call.redMs !== undefined).length,
    genuineCareful: genuine.filter(call => call.careful && call.redMs === undefined).length,
    recall: scams.length ? times.length / scams.length : null, fpr: genuine.length ? genuineRed / genuine.length : null,
    medianRedMs: times.length ? (times[Math.floor(times.length / 2)] + times[Math.floor((times.length - 1) / 2)]) / 2 : null }
}

function replayNumeric(calls, red, careful = 1) {
  return summarize(calls.map(({ prefixes, ...call }) => ({ ...call,
    redMs: prefixes.find(prefix => prefix.strong || prefix.canEscalate && prefix.prob >= red)?.ms,
    careful: prefixes.some(prefix => prefix.ruleCareful || prefix.prob >= careful),
  })))
}

function gate(metrics) { return metrics.recall >= .90 && metrics.fpr <= .10 }

function validationRank(a, b) {
  return Number(gate(b.validation)) - Number(gate(a.validation))
    || Number(b.validation.fpr <= .05) - Number(a.validation.fpr <= .05)
    || Number(b.validation.fpr <= .10) - Number(a.validation.fpr <= .10)
    || b.validation.recall - a.validation.recall || a.validation.fpr - b.validation.fpr
    || (a.validation.medianRedMs ?? Infinity) - (b.validation.medianRedMs ?? Infinity)
}

function identityFor(bundle, contextPath) {
  return { headsSha256: fileHash(join(bundle, 'heads.json')), modelSha256: fileHash(join(bundle, 'onnx/model_quantized.onnx')),
    contextSha256: fileHash(contextPath), sourceSha256 }
}

function checkIdentity(data, expected, includeSource = true) {
  for (const [key, value] of Object.entries(expected)) {
    if (!includeSource && key === 'sourceSha256') continue
    if (data[key] !== value) throw new Error('Artifact fingerprint differs for ' + key)
  }
}

const [mode, output, ...args] = process.argv.slice(2)
if (!output || !['stage', 'stage-beta'].includes(mode) && existsSync(output)) throw new Error('Missing output or result already exists')
if (mode === 'prefixes' || mode === 'calibrate') {
  const [bundle, contextPath, rawPath, ...inputs] = args
  const paths = mode === 'prefixes' ? inputs : inputs.slice(2)
  const identity = identityFor(bundle, contextPath)
  const raw = json(rawPath)
  const { thresholds } = json(join(bundle, 'heads.json'))
  checkIdentity(raw, identity, false)
  const expected = mode === 'prefixes' ? TRAIN : [VALIDATION]
  if (!sameSplit(paths, expected)) throw new Error('Wrong call split for this action')
  const sets = Object.fromEntries(paths.map(path => [basename(path), fileHash(path)]))
  const modes = Object.fromEntries([1, 2, 3].map(count => [count, prefixes(callsFor(raw, paths, count, thresholds))]))
  if (mode === 'prefixes') {
    freeze(output, { ...identity, sets, features: callFeatureNames, modes })
  } else {
    const [aggregatorsPath, priorPath] = inputs
    const aggregators = json(aggregatorsPath)
    checkIdentity(aggregators, identity)
    if (!equal(aggregators.features, callFeatureNames)) throw new Error('Wrong feature schema')
    const prior = json(priorPath)
    if (prior.headsSha256 !== identity.headsSha256 || prior.modelSha256 !== identity.modelSha256) throw new Error('Wrong single-text policy')
    const variants = Object.entries(modes).map(([count, calls]) => {
      const model = aggregators.models[count]
      for (const call of calls) for (const prefix of call.prefixes) prefix.prob = callProbability(prefix.values, model)
      const trials = Array.from({ length: 201 }, (_, i) => ({ red: i / 200, validation: replayNumeric(calls, i / 200) }))
      const choice = trials.slice(1).sort(validationRank)[0]
      const carefulTrials = trials.filter(trial => trial.red < choice.red).map(trial => ({ careful: trial.red,
        validation: replayNumeric(calls, choice.red, trial.red) }))
      const bestCareful = carefulTrials.sort((a, b) =>
        Number(b.validation.scamAtLeastCareful / b.validation.scams >= .95) - Number(a.validation.scamAtLeastCareful / a.validation.scams >= .95)
        || a.validation.genuineCareful - b.validation.genuineCareful || b.validation.scamAtLeastCareful - a.validation.scamAtLeastCareful
        || b.careful - a.careful)[0]
      const aggregator = { version: 1, features: callFeatureNames, ...model, red: choice.red, careful: bestCareful?.careful ?? 0 }
      if (!validCallAggregator(aggregator)) throw new Error('Unable to calibrate separate Careful and red cutoffs')
      return { segments: Number(count), aggregator, validation: bestCareful?.validation ?? choice.validation, trials, carefulTrials }
    })
    freeze(output, { ...identity, sets, thresholds, trainingSets: aggregators.sets, fitSha256: fileHash(aggregatorsPath),
      trainingPrefixSha256: aggregators.prefixSha256, singleTextPolicy: prior.policy, variants })
    console.log(JSON.stringify(variants.map(({ segments, validation, aggregator }) => ({ segments, validation, red: aggregator.red, careful: aggregator.careful }))))
  }
} else if (mode === 'choose') {
  const [holdoutSha256, configHash, ...paths] = args
  if (!/^[a-f0-9]{64}$/u.test(holdoutSha256) || !/^[a-f0-9]{64}$/u.test(configHash)
    || !readFileSync('docs/evidence/README.md', 'utf8').includes(holdoutSha256) || paths.length < 1 || paths.length > 2) {
    throw new Error('Selection requires a calibrated candidate and a previously recorded seal')
  }
  const variants = paths.reduce((all, path) => {
    const candidate = json(path)
    if (candidate.sourceSha256 !== sourceSha256) throw new Error('Calibration source changed')
    for (const variant of candidate.variants.filter(item => item.segments >= 2)) all.push({ candidate, variant, path, validation: variant.validation })
    return all
  }, []).sort(validationRank)
  const { candidate, variant, path } = variants[0]
  const { headsSha256, modelSha256, contextSha256, trainingSets, trainingPrefixSha256 } = candidate
  const fitted = json(path.replace(/-calibration\.json$/u, '-heads.json'))
  if (fileHash(path.replace(/-calibration\.json$/u, '-heads.json')) !== contextSha256) throw new Error('Selected context head file differs')
  freeze(output, { variant: 'context-call', headsSha256, modelSha256, contextSha256, sourceSha256, configHash, trainingSets,
    trainingPrefixSha256, calibrationSha256: fileHash(path), calibration: basename(path), holdoutSha256,
    thresholds: candidate.thresholds,
    context: { segments: variant.segments, scam: fitted.heads[variant.segments] },
    policy: { ...candidate.singleTextPolicy, aggregator: variant.aggregator }, validation: variant.validation,
    compared: variants.map(item => ({ calibration: basename(item.path), segments: item.variant.segments, ...item.validation })) })
  console.log(JSON.stringify({ calibration: basename(path), segments: variant.segments, validation: variant.validation, policySha256: fileHash(output) }))
} else if (mode === 'evaluate') {
  const [presetPath, rawPath, ...paths] = args
  const preset = json(presetPath)
  const sealed = sameSplit(paths, [SEALED])
  if (preset.variant !== 'context-call' || preset.sourceSha256 !== sourceSha256 || (!sealed && !sameSplit(paths, INSPECTED))
    || sealed && fileHash(paths[0]) !== preset.holdoutSha256) throw new Error('Frozen evaluation input mismatch')
  const raw = json(rawPath)
  const modelIdentity = { headsSha256: preset.headsSha256, modelSha256: preset.modelSha256, contextSha256: preset.contextSha256 }
  checkIdentity(raw, modelIdentity)
  if (sealed && raw.policySha256 !== fileHash(presetPath)) throw new Error('Sealed predictions belong to another policy')
  if (sealed) writeFileSync(join(dirname(presetPath), preset.holdoutSha256 + '.sealed-replay.lock'), fileHash(presetPath), { flag: 'wx' })
  const calls = callsFor(raw, paths, preset.context.segments, preset.thresholds)
  const rows = calls.map(({ windows, ...call }) => {
    const live = new LiveCallDecision()
    let careful = false
    let peak = 0
    for (const { observation, ms } of windows) {
      const scored = live.score({ ...observation, model: { ...observation.model, policy: preset.policy } }, ms, true)
      peak = Math.max(peak, scored.score)
      if (scored.level === 'scam-likely') return { ...call, redMs: ms, careful, score: scored.score, evidence: scored.callEvidence }
      if (scored.level === 'careful') careful = true
    }
    return { ...call, careful, score: peak }
  })
  const metrics = summarize(rows)
  const scripts = Object.fromEntries(SCRIPTS.map(script => [script, summarize(rows.filter(row => row.script === script))]))
  const genuineTypes = Object.fromEntries(TYPES.map(type => [type, summarize(rows.filter(row => row.type === type))]))
  const passed = gate(metrics) && (!sealed || metrics.scams >= 50 && metrics.genuine >= 50)
  freeze(output, { ...modelIdentity, sourceSha256, policySha256: fileHash(presetPath), split: sealed ? 'sealed' : 'inspected',
    passed, metrics, scripts, genuineTypes, sets: paths.map(path => ({ file: basename(path), sha256: fileHash(path) })),
    misses: rows.filter(row => row.label === 'scam' && row.redMs === undefined),
    falseAlarms: rows.filter(row => row.label === 'safe' && row.redMs !== undefined), rows })
  console.log(JSON.stringify({ passed, metrics, scripts, genuineTypes }))
  if (!passed) process.exitCode = 1
} else if (mode === 'stage' || mode === 'stage-beta') {
  const [bundle, presetPath, windowPath, callPath] = args
  const preset = json(presetPath)
  const windows = json(windowPath)
  const calls = json(callPath)
  const policySha256 = fileHash(presetPath)
  const approvedBeta = mode === 'stage-beta' &&
    policySha256 === '4e2a049adb889e51b177549007998654ef3598d7e073d12da748dd8bacc36e17' &&
    preset.holdoutSha256 === 'f6fa98035a0e9b998a5158600ff16341e4e0474fcd587bc7d4b6372fb9d06957' &&
    calls.metrics?.scams === 54 && calls.metrics?.genuine === 54 && calls.metrics?.scamRed === 44 && calls.metrics?.genuineRed === 11
  const evaluatedSource = approvedBeta ? preset.sourceSha256 : sourceSha256
  for (const report of [windows, calls]) checkIdentity(report, { headsSha256: preset.headsSha256, modelSha256: preset.modelSha256, policySha256, sourceSha256: evaluatedSource })
  if (preset.variant !== 'context-call' || preset.sourceSha256 !== evaluatedSource || calls.split !== 'sealed'
    || !windows.passed || (mode === 'stage-beta' ? !approvedBeta : !calls.passed)
    || preset.headsSha256 !== fileHash(join(bundle, 'heads.json')) || preset.modelSha256 !== fileHash(join(bundle, 'onnx/model_quantized.onnx'))
    || calls.contextSha256 !== preset.contextSha256 || windows.predictionsSha256 !== fileHash(join(bundle, 'predictions.json'))
    || calls.sets.length !== 1 || calls.sets[0].file !== SEALED || calls.sets[0].sha256 !== preset.holdoutSha256
    || fileHash(join('data', SEALED)) !== preset.holdoutSha256 || existsSync(join(output, 'manifest.json'))) {
    throw new Error('Every frozen gate including the sealed call gate must pass before staging')
  }
  const manifest = json(join(bundle, 'manifest.json'))
  const files = []
  const contents = []
  for (const file of manifest.files) {
    let bytes = readFileSync(join(bundle, file.path))
    if (bytes.length !== file.bytes || sha(bytes) !== file.sha256) throw new Error('Base model asset failed validation')
    if (file.path === 'heads.json') bytes = Buffer.from(JSON.stringify({ ...JSON.parse(bytes), policy: preset.policy,
      context: preset.context, configHash: preset.configHash, callPolicySha256: policySha256, baseHeadsSha256: preset.headsSha256 }) + '\n')
    files.push({ path: file.path, bytes: bytes.length, sha256: sha(bytes) })
    contents.push(bytes)
  }
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0)
  if (totalBytes > 40_000_000) throw new Error('Bundle exceeds the release budget')
  for (const [index, { path }] of files.entries()) {
    const destination = resolve(output, path)
    mkdirSync(dirname(destination), { recursive: true })
    writeFileSync(destination, contents[index])
  }
  freeze(join(output, 'manifest.json'), { ...manifest, configHash: preset.configHash, files, totalBytes })
  console.log(JSON.stringify({ totalBytes, policySha256 }))
} else {
  throw new Error('Expected prefixes, calibrate, choose, evaluate, stage, or stage-beta')
}
