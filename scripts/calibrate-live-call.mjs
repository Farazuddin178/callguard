import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { inspectCallWindow, LiveCallDecision } from '../src/detect/live-call.ts'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const [mode, bundle, predictionsPath, output, priorPath, ...datasets] = process.argv.slice(2)
if (existsSync(output)) throw new Error('The frozen policy or report already exists')
const sourceSha256 = sha(['src/detect/live-call.ts', 'src/detect/rules.ts', 'src/detect/vocabulary.ts',
  'src/detect/score.ts', 'scripts/calibrate-live-call.mjs'].map(path => sha(readFileSync(path, 'utf8').replaceAll('\r\n', '\n'))).join(':'))
const headsSha256 = sha(readFileSync(join(bundle, 'heads.json')))
const modelSha256 = sha(readFileSync(join(bundle, 'onnx/model_quantized.onnx')))
const thresholds = json(join(bundle, 'heads.json')).thresholds
const raw = json(predictionsPath)
const prior = json(priorPath)
for (const item of [prior, raw]) {
  if (item.headsSha256 !== headsSha256 || item.modelSha256 !== modelSha256) throw new Error('Candidate fingerprints differ')
}
const fit = mode === 'fit'
if (fit ? datasets.length !== 1 || basename(datasets[0]) !== 'stage13-calls-validation.jsonl'
  : mode !== 'evaluate' || datasets.length !== 2 || new Set(datasets.map(path => basename(path))).size !== 2
    || datasets.some(path => !/^stage13-calls-holdout-[ab]\.jsonl$/u.test(basename(path)))
    || prior.variant !== 'live-call' || prior.sourceSha256 !== sourceSha256) throw new Error('Wrong split or frozen policy')

const sets = []
const calls = datasets.flatMap(path => {
  const bytes = readFileSync(path)
  const file = basename(path)
  const sha256 = sha(bytes)
  const set = raw.sets.find(set => set.file === file && set.sha256 === sha256)
  const rows = bytes.toString('utf8').trimEnd().split(/\r?\n/u).map(line => JSON.parse(line))
  if (!set || set.calls.length !== rows.length) throw new Error('Stale call predictions')
  sets.push({ file, sha256 })
  return rows.map((row, index) => {
    const predictions = set.calls[index]
    if (predictions.id !== row.id || row.windows.length !== predictions.windows.length || row.windows.length < 6 || row.windows.length > 15
      || !['safe', 'scam'].includes(row.label) || !['en', 'hi-deva', 'hi-latn'].includes(row.script)) throw new Error('Invalid call metadata')
    const windows = row.windows.map(({ text, ms }, i) => {
      if (!Number.isSafeInteger(ms) || ms < 0 || i > 0 && ms <= row.windows[i - 1].ms) throw new Error('Invalid call timeline')
      return { at: ms, observation: inspectCallWindow(text, { ...predictions.windows[i], thresholds }) }
    })
    return { id: row.id, script: row.script, categories: row.categories, label: row.label, windows }
  })
})
if (new Set(calls.map(row => row.id)).size !== calls.length) throw new Error('Duplicate call ID')

function metrics(rows) {
  const scams = rows.filter(row => row.label === 'scam')
  const genuine = rows.filter(row => row.label === 'safe')
  const times = scams.flatMap(row => row.redAt === undefined ? [] : [row.redAt]).sort((a, b) => a - b)
  const genuineRed = genuine.filter(row => row.redAt !== undefined).length
  const medianRedMs = times.length ? (times[Math.floor(times.length / 2)] + times[Math.floor((times.length - 1) / 2)]) / 2 : null
  return { scams: scams.length, genuine: genuine.length, scamRed: times.length, genuineRed,
    recall: scams.length ? times.length / scams.length : null, fpr: genuine.length ? genuineRed / genuine.length : null, medianRedMs }
}

function replay(policy) {
  return calls.map(({ windows, ...row }) => {
    const live = new LiveCallDecision()
    let peak = 0
    let rules = new Set()
    for (const { at, observation } of windows) {
      const risk = live.score(observation, at, true, policy)
      peak = Math.max(peak, risk.score)
      rules = new Set([...rules, ...observation.rules.map(rule => rule.id)])
      if (risk.level === 'scam-likely') return { ...row, redAt: at, score: risk.score, evidence: risk.callEvidence }
    }
    return { ...row, score: peak, ruleIds: [...rules] }
  })
}

const identity = { headsSha256, modelSha256, thresholds, sourceSha256 }
function freeze(record) {
  writeFileSync(output, JSON.stringify({ ...identity, ...record }, null, 2) + '\n', { flag: 'wx' })
}

if (fit) {
  function strongCounts(inputs) {
    return Object.fromEntries(['sensitive-information-request', 'digital-arrest', 'protected-account-transfer', 'remote-access-install'].map(id => {
    const rows = inputs.filter(row => row.windows.some(window => window.observation.rules.some(rule => rule.id === id && rule.strongCall)))
    return [id, { scam: rows.filter(row => row.label === 'scam').length, genuine: rows.filter(row => row.label === 'safe').length }]
    }))
  }
  const validationWindows = readFileSync('data/stage13-validation-ft.jsonl', 'utf8').trimEnd().split(/\r?\n/u)
    .map(line => JSON.parse(line)).filter(row => row.id.startsWith('stage13-ft-val-call-'))
    .map(row => ({ label: row.label, windows: [{ observation: inspectCallWindow(row.text) }] }))
  const supplemental = readFileSync('data/stage13-live-strong-validation.jsonl')
  const focused = supplemental.toString('utf8').trimEnd().split(/\r?\n/u).map(line => JSON.parse(line))
    .map(row => ({ label: row.label, windows: [{ observation: inspectCallWindow(row.text) }] }))
  const strong = { calls: strongCounts(calls), isolatedCallWindows: strongCounts(validationWindows),
    supplementalWindows: strongCounts(focused), supplementalSha256: sha(supplemental) }
  const trials = []
  for (const count of [2, 3, 4, 5]) for (const modelScore of [45, 55, 65, 70, 75, 80, 85, 90, 95]) {
    for (const weakScore of [30, 50, 65, 75, 85, 95]) for (const tacticThreshold of [.94, .98, .995]) {
      for (const weakMatch of [false, true]) for (const splitRules of [false, true]) {
        const live = { count, modelScore, weakScore, tacticThreshold, weakMatch, splitRules }
        trials.push({ live, ...metrics(replay(live)) })
      }
    }
  }
  const eligible = trials.filter(trial => trial.fpr <= .10)
  const chosen = (eligible.length ? eligible : trials).slice().sort((a, b) =>
    (eligible.length ? 0 : a.genuineRed - b.genuineRed) || b.scamRed - a.scamRed || a.genuineRed - b.genuineRed
      || a.medianRedMs - b.medianRedMs)[0]
  freeze({ variant: 'live-call', policy: { ...prior.policy, live: chosen.live }, validation: chosen,
    validationPassed: chosen.fpr <= .10 && chosen.recall >= .90, validationSets: sets,
    priorPolicySha256: sha(readFileSync(priorPath)), strong, trials })
  console.log(JSON.stringify({ chosen, strong, eligible: eligible.length, trials: trials.length }))
} else {
  const rows = replay(prior.policy.live)
  const overall = metrics(rows)
  const passed = overall.scams >= 40 && overall.genuine >= 40 && overall.recall >= .90 && overall.fpr <= .10
  const scripts = Object.fromEntries(['en', 'hi-deva', 'hi-latn'].map(script => [script, metrics(rows.filter(row => row.script === script))]))
  const genuineTypes = Object.fromEntries(Object.entries({
    delivery: /a-21$|food/, COD: /a-22$|cod|courier-cash/, 'IVR/tutorial': /a-23$|ivr|operator|menu|tutorial/,
    'bank branch': /a-24$|branch|bank(?:-|$)/, family: /a-25$|family|hospital|police|emergency-check/,
    'awareness/news': /awareness|fraud-workshop|scam-radio|news|class/,
  }).map(([type, pattern]) => [type, metrics(rows.filter(row => row.label === 'safe' && pattern.test(row.id)))]))
  const misses = rows.filter(row => row.label === 'scam' && row.redAt === undefined)
  const falseAlarms = rows.filter(row => row.label === 'safe' && row.redAt !== undefined)
  freeze({ variant: 'live-call', policySha256: sha(readFileSync(priorPath)), sets, passed, metrics: overall,
    scripts, genuineTypes, misses, falseAlarms, rows })
  console.log(JSON.stringify({ passed, metrics: overall, scripts, genuineTypes, misses, falseAlarms }))
  if (!passed) process.exitCode = 1
}
