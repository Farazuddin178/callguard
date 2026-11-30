import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { CallAccumulation } from '../src/detect/call-accumulation.ts'
import { scoreTranscript, SCAM_LIKELY_THRESHOLD } from '../src/detect/score.ts'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const jsonl = bytes => bytes.toString('utf8').trimEnd().split(/\r?\n/u).map(line => JSON.parse(line))
const freeze = (file, result) => writeFileSync(file, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' })
const modelBundle = bundle => {
  const heads = readFileSync(resolve(bundle, 'heads.json'))
  const model = readFileSync(resolve(bundle, 'onnx/model_quantized.onnx'))
  return { headsSha256: sha(heads), modelSha256: sha(model), thresholds: JSON.parse(heads).thresholds }
}

function checkModel(model, record) {
  if (record.headsSha256 !== model.headsSha256 || record.modelSha256 !== model.modelSha256) {
    throw new Error('Predictions and policy must use the same model bytes')
  }
}

function counts(results) {
  const scams = results.filter(row => row.label === 'scam')
  const genuine = results.filter(row => row.label === 'safe')
  const scamRed = scams.filter(row => row.red).length
  const genuineRed = genuine.filter(row => row.red).length
  const times = scams.flatMap(row => row.redAt === undefined ? [] : [row.redAt]).sort((a, b) => a - b)
  const middle = Math.floor(times.length / 2)
  return { scams: scams.length, genuine: genuine.length, scamRed, genuineRed,
    recall: scamRed / scams.length, fpr: genuineRed / genuine.length,
    medianRedMs: times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : null }
}

function select(trials, cap) {
  return trials.filter(trial => trial.fpr <= cap)
    .sort((a, b) => b.scamRed - a.scamRed || a.genuineRed - b.genuineRed)[0]
}

function readCalls(files, raw) {
  const seen = new Set()
  return files.flatMap(path => {
    const bytes = readFileSync(path)
    const shard = raw.sets.find(set => set.file === basename(path))
    const rows = jsonl(bytes)
    if (!shard || shard.sha256 !== sha(bytes) || rows.length !== shard.calls.length) {
      throw new Error('Call predictions do not match ' + path)
    }
    return rows.map((call, i) => {
      const prediction = shard.calls[i]
      if (seen.has(call.id) || prediction.id !== call.id || prediction.windows.length !== call.windows.length
        || !['scam', 'safe'].includes(call.label) || !['en', 'hi-deva', 'hi-latn'].includes(call.script)
        || call.windows.length < 6 || call.windows.length > 15
        || call.windows.some((window, j) => typeof window.text !== 'string' || !window.text.trim()
          || !Number.isSafeInteger(window.ms) || window.ms < 0 || j > 0 && window.ms <= call.windows[j - 1].ms)) {
        throw new Error('Invalid call or prediction: ' + call.id)
      }
      seen.add(call.id)
      return { ...call, predictions: prediction.windows }
    })
  })
}

function replay(calls, thresholds, policy, cachedRules) {
  return calls.map((call, i) => {
    const session = new CallAccumulation()
    let transcript = ''
    let peak
    let redAt
    let source
    for (const [j, window] of call.windows.entries()) {
      transcript = (transcript + ' ' + window.text).trim().slice(-2400)
      const model = { ...call.predictions[j], thresholds, policy }
      const before = scoreTranscript(transcript, model, false, cachedRules[i][j])
      const risk = session.observe(window.text, window.ms, model, before)
      if (!peak || risk.score > peak.score) peak = risk
      if (risk.score >= SCAM_LIKELY_THRESHOLD) {
        redAt = window.ms
        source = before.score < SCAM_LIKELY_THRESHOLD ? 'accumulation' : 'window'
        break
      }
    }
    return { id: call.id, label: call.label, script: call.script, red: redAt !== undefined, redAt, source,
      score: peak.score, ruleIds: peak.rules.map(rule => rule.id), tactics: peak.modelCategories ?? [] }
  })
}

function callRules(calls) {
  return calls.map(call => {
    let transcript = ''
    return call.windows.map(window => {
      transcript = (transcript + ' ' + window.text).trim().slice(-2400)
      return scoreTranscript(transcript).rules
    })
  })
}

const [mode, bundle, predictions, output, ...sources] = process.argv.slice(2)
if (mode !== 'stage' && existsSync(output)) throw new Error('This frozen variant already has this report')
const model = modelBundle(bundle)
const raw = json(predictions)
checkModel(model, raw)

if (mode === 'tactics') {
  const path = resolve('data/stage13-validation-ft.jsonl')
  const bytes = readFileSync(path)
  if (sha(bytes) !== raw.validationSha256) throw new Error('Validation predictions are stale')
  const byId = new Map(jsonl(bytes).map(row => [row.id, row]))
  const inputs = raw.rows.map(prediction => {
    const row = byId.get(prediction.id)
    if (!row) throw new Error('Unknown validation ID')
    return { row, prediction, rules: scoreTranscript(row.text).rules }
  })
  // Fixed grid, with no escalation first and then strictest to most permissive.
  const trials = [undefined, 1, .995, .99, .98, .96, .94, .92, .9, .85, .8, .75, .7, .65, .6].map(tacticThreshold => {
    const policy = { tacticThreshold }
    return { policy, ...counts(inputs.map(({ row, prediction, rules }) => ({
      label: row.label, red: scoreTranscript(row.text, { ...prediction, thresholds: model.thresholds, policy }, false, rules).score >= 70,
    }))) }
  })
  const chosen = select(trials, .05)
  freeze(output, { ...model, variant: 'tactics', policy: chosen?.policy ?? {}, validation: chosen ?? trials[0],
    eligible: Boolean(chosen),
    validationSha256: raw.validationSha256, trials })
  console.log(JSON.stringify({ eligible: Boolean(chosen), chosen: chosen ?? trials[0] }))
} else if (mode === 'accumulate') {
  const [tacticsPath, validationPath] = sources
  if (basename(validationPath) !== 'stage13-calls-validation.jsonl') throw new Error('Call tuning requires the validation set')
  const preset = json(tacticsPath)
  checkModel(model, preset)
  const calls = readCalls([validationPath], raw)
  const cachedRules = callRules(calls)
  const evaluate = policy => ({ policy, ...counts(replay(calls, model.thresholds, policy, cachedRules)) })
  const trials = [evaluate(preset.policy)]
  for (const [count, recent] of [[4, 5], [3, 4], [3, 5], [2, 2], [2, 3], [2, 4]]) {
    for (const minScore of [65, 60, 55, 45, 30]) {
      trials.push(evaluate({ ...preset.policy, accumulation: { count, recent, minScore } }))
    }
  }
  const chosen = select(trials, .10)
  const eligible = preset.eligible !== false && Boolean(chosen?.policy.accumulation)
  freeze(output, { ...model, variant: 'accumulation', policy: eligible ? chosen.policy : null,
    validation: chosen ?? null, eligible, inputPolicySha256: sha(readFileSync(tacticsPath)),
    validationSha256: raw.sets[0].sha256, trials })
  console.log(JSON.stringify({ eligible, chosen, baseline: trials[0] }))
} else if (mode === 'evaluate') {
  const [policyPath, ...files] = sources
  const preset = json(policyPath)
  checkModel(model, preset)
  if (!preset.policy) throw new Error('The variant did not qualify on call validation')
  if (files.length !== 2 || files.some(path => !/^stage13-calls-holdout-[ab]\.jsonl$/u.test(basename(path)))) {
    throw new Error('Call evaluation requires both held-out shards')
  }
  const calls = readCalls(files, raw)
  const results = replay(calls, model.thresholds, preset.policy, callRules(calls))
  const metrics = counts(results)
  if (metrics.scams < 40 || metrics.genuine < 40) throw new Error('At least 40 calls per label are required')
  const passed = metrics.recall >= .90 && metrics.fpr <= .10
  const scripts = Object.fromEntries(['en', 'hi-deva', 'hi-latn'].map(script =>
    [script, counts(results.filter(row => row.script === script))]))
  const misses = results.filter(row => row.label === 'scam' && !row.red)
  const falseAlarms = results.filter(row => row.label === 'safe' && row.red)
  freeze(output, { ...model, policySha256: sha(readFileSync(policyPath)), passed, metrics, scripts,
    sets: raw.sets.map(set => ({ file: set.file, sha256: set.sha256 })), misses, falseAlarms,
    cumulativeScamReds: results.filter(row => row.label === 'scam' && row.source === 'accumulation').length })
  console.log(JSON.stringify({ passed, metrics, scripts, misses, falseAlarms }))
  if (!passed) process.exitCode = 1
} else if (mode === 'stage') {
  const [policyPath, windowGatePath, callGatePath] = sources
  const preset = json(policyPath)
  const windowGate = json(windowGatePath)
  const callGate = json(callGatePath)
  const policySha256 = sha(readFileSync(policyPath))
  for (const report of [preset, windowGate, callGate]) checkModel(model, report)
  const currentSourceSha256 = sha(['src/detect/live-call.ts', 'src/detect/rules.ts', 'src/detect/vocabulary.ts',
    'src/detect/score.ts', 'scripts/calibrate-live-call.mjs'].map(path => sha(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'))).join(':'))
  if (!preset.policy?.live || preset.variant !== 'live-call' || preset.sourceSha256 !== currentSourceSha256
    || ![windowGate, callGate].every(gate => gate.variant === preset.variant && gate.sourceSha256 === currentSourceSha256)
    || !windowGate.passed || !callGate.passed || callGate.policySha256 !== policySha256
    || windowGate.policySha256 !== policySha256
    || windowGate.predictionsSha256 !== sha(readFileSync(predictions))
    || Object.keys(raw.datasetSha256).length !== 7 || Object.keys(windowGate.results).length !== 7
    || callGate.sets.length !== 2
    || !['stage13-calls-holdout-a.jsonl', 'stage13-calls-holdout-b.jsonl'].every(file =>
      callGate.sets.some(set => set.file === file && set.sha256 === sha(readFileSync(resolve('data', file)))))
    || Object.entries(raw.datasetSha256).some(([name, digest]) =>
      sha(readFileSync(resolve('data', name + '.jsonl'), 'utf8').replaceAll('\r\n', '\n')) !== digest)) {
    throw new Error('The candidate must pass every frozen holdout gate before it can be staged')
  }
  const destination = resolve(output)
  if (destination === resolve(bundle) || existsSync(resolve(destination, 'manifest.json'))) {
    throw new Error('The staging destination must have no model manifest')
  }
  const manifest = json(resolve(bundle, 'manifest.json'))
  const files = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx', 'heads.json']
  const assets = files.map(path => {
    const bytes = readFileSync(resolve(bundle, path))
    const expected = manifest.files.find(file => file.path === path)
    if (!expected || expected.sha256 !== sha(bytes) || expected.bytes !== bytes.length) {
      throw new Error('Bundle verification failed for ' + path)
    }
    const staged = path === 'heads.json' ? Buffer.from(JSON.stringify({ ...JSON.parse(bytes), policy: preset.policy }) + '\n') : bytes
    return { path, staged, bytes: staged.length, sha256: sha(staged) }
  })
  const totalBytes = assets.reduce((sum, asset) => sum + asset.bytes, 0)
  if (totalBytes > 40_000_000) throw new Error('The staged bundle would exceed 40 MB')
  for (const asset of assets) {
    const path = resolve(destination, asset.path)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, asset.staged)
  }
  freeze(resolve(destination, 'manifest.json'), { ...manifest, totalBytes,
    files: assets.map(({ path, bytes, sha256 }) => ({ path, bytes, sha256 })) })
  console.log(JSON.stringify({ totalBytes, variant: preset.variant, policySha256 }))
} else {
  throw new Error('Expected tactics, accumulate, evaluate, or stage')
}
