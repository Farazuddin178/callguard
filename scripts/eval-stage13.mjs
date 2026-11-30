import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { scoreTranscript, semanticCategories, semanticScore, SCAM_LIKELY_THRESHOLD } from '../src/detect/score.ts'

const datasets = ['test', 'paraphrase', 'stage10-probe', 'stage10-followup', 'stage10-second', 'message-probe', 'stage13-asr']
const [predictionsPath = '.stage13-work/predictions.json', bundle = 'public/scam-model', gatePath, policyPath] = process.argv.slice(2)
if (gatePath && policyPath && existsSync(gatePath)) throw new Error('This frozen variant already has a window report')
const readJson = path => JSON.parse(readFileSync(path, 'utf8'))
const sha256 = contents => createHash('sha256').update(contents).digest('hex')
const headsFile = readFileSync(resolve(bundle, 'heads.json'))
const { thresholds, configHash, schemaVersion, policy } = JSON.parse(headsFile)
const predictionsFile = readFileSync(predictionsPath)
const predictions = JSON.parse(predictionsFile)
const manifest = readJson(resolve(bundle, 'manifest.json'))
const modelSha256 = manifest.files.find(file => file.path === 'onnx/model_quantized.onnx').sha256
const headsSha256 = sha256(headsFile)
const policyBytes = policyPath && readFileSync(policyPath)
const preset = policyBytes && JSON.parse(policyBytes)
const liveGate = preset?.variant === 'live-call' || preset?.variant === 'context-call'
if ((preset?.variant === 'live-call' && !preset.policy?.live)
  || (preset?.variant === 'context-call' && !preset.policy?.aggregator)) throw new Error('Missing frozen live-call policy')
if (schemaVersion !== 1 || predictions.schemaVersion !== 1 || predictions.configHash !== configHash
  || predictions.headsSha256 !== headsSha256 || predictions.modelSha256 !== modelSha256
  || !(thresholds.careful > 0 && thresholds.careful < thresholds.red && thresholds.red <= 1)) {
  throw new Error('The heads and held-out predictions must come from the same training configuration')
}
if (preset && (preset.headsSha256 !== headsSha256 || preset.modelSha256 !== modelSha256)) {
  throw new Error('The frozen policy belongs to a different model')
}

const red = value => value >= SCAM_LIKELY_THRESHOLD
const probability = value => Number.isFinite(value) && value >= 0 && value <= 1
const modes = ['rules', 'model', 'combined']
const rate = (count, total) => total ? `${(100 * count / total).toFixed(1)}% (${count}/${total})` : 'n/a'
const failures = []
const results = {}
for (const dataset of datasets) {
  const contents = readFileSync(resolve('data', dataset + '.jsonl'), 'utf8').replaceAll('\r\n', '\n')
  if (predictions.datasetSha256[dataset] !== sha256(contents)) {
    throw new Error('Predictions are stale for ' + dataset)
  }
  const calls = contents.trimEnd().split('\n')
    .map(line => JSON.parse(line))
  const rows = predictions.datasets[dataset]
  if (!rows || rows.length !== calls.length) throw new Error('Prediction count mismatch in ' + dataset)
  const byId = new Map(rows.map(row => [row.id, row]))
  const scored = calls.map(call => {
    const prediction = byId.get(call.id)
    if (!prediction || !probability(prediction.probability)
      || prediction.categories.length !== semanticCategories.length
      || new Set(prediction.categories.map(({ id }) => id)).size !== semanticCategories.length
      || prediction.categories.some(category => !semanticCategories.includes(category.id) || !probability(category.probability))) {
      throw new Error('Invalid semantic prediction for ' + call.id)
    }
    const evidence = { ...prediction, thresholds, policy: preset ? preset.policy : policy }
    const combined = scoreTranscript(call.text, evidence)
    const ruleRisk = scoreTranscript(call.text)
    const modelRisk = semanticScore(evidence)
    if (red(combined.score) && !combined.rules.length && !combined.modelCategories?.length) {
      failures.push('Missing explanation for ' + call.id)
    }
    return { ...call, rules: red(ruleRisk.score), model: red(modelRisk), combined: red(combined.score), careful: combined.score >= 30,
      ruleScore: ruleRisk.score, modelScore: modelRisk, score: combined.score, probability: prediction.probability,
      ruleIds: combined.rules.map(rule => rule.id),
      categoriesFromModel: [...prediction.categories].sort((a, b) => b.probability - a.probability).slice(0, 3) }
  })
  const categoryGroups = [...new Set(calls.flatMap(call => call.categories))].sort()
    .map(category => [category, scored.filter(row => row.categories.includes(category))])
  console.log(`\n${dataset}\n\n| Category | Rules recall | Rules FPR | Model recall | Model FPR | Combined recall | Combined FPR |`)
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
  for (const [category, group] of [['Overall', scored], ...categoryGroups]) {
    const scam = group.filter(row => row.label === 'scam')
    const safe = group.filter(row => row.label === 'safe')
    const values = modes.flatMap(mode => [rate(scam.filter(row => row[mode]).length, scam.length),
      rate(safe.filter(row => row[mode]).length, safe.length)])
    console.log(`| ${category} | ${values.join(' | ')} |`)
  }
  const scam = scored.filter(row => row.label === 'scam')
  const safe = scored.filter(row => row.label === 'safe')
  const missed = scam.filter(row => !row.combined)
  const falseAlarms = safe.filter(row => row.combined)
  const sources = Object.fromEntries([['scam', scam], ['safe', safe]].map(([label, group]) => [label, {
    rulesOnly: group.filter(row => row.combined && row.rules && !row.model).length,
    modelOnly: group.filter(row => row.combined && row.model && !row.rules).length,
    both: group.filter(row => row.combined && row.rules && row.model).length,
  }]))
  console.log('\nRed sources (scam/genuine) | Rules only | Model only | Both |')
  console.log('| --- | ---: | ---: | ---: |')
  for (const [label, counts] of Object.entries(sources)) {
    console.log(`| ${label} | ${counts.rulesOnly} | ${counts.modelOnly} | ${counts.both} |`)
  }
  function explain(row) {
    return { id: row.id, ruleScore: row.ruleScore, modelScore: row.modelScore, score: row.score,
      probability: row.probability, ruleIds: row.ruleIds, modelCategories: row.categoriesFromModel }
  }
  const misses = missed.map(explain)
  const genuineReds = falseAlarms.map(explain)
  console.log('\nCombined misses')
  for (const row of misses) console.log(JSON.stringify(row))
  console.log('Combined false alarms')
  for (const row of genuineReds) console.log(JSON.stringify(row))
  const carefulMisses = scam.filter(row => !row.careful).map(explain)
  results[dataset] = { scams: scam.length, genuine: safe.length, sources, misses, genuineReds,
    ...(liveGate && dataset === 'stage13-asr' && { carefulMisses, carefulRecall: 1 - carefulMisses.length / scam.length }) }
  const noisyLive = liveGate && dataset === 'stage13-asr'
  if (noisyLive) {
    console.log(`\nCareful-or-above scam recall ${rate(scam.length - carefulMisses.length, scam.length)}`)
    console.log(`Red scam recall ${rate(scam.length - misses.length, scam.length)}`)
    for (const row of carefulMisses) console.log(JSON.stringify(row))
  }
  if ((noisyLive ? carefulMisses.length : missed.length) / scam.length > 0.10 || falseAlarms.length / safe.length > 0.10) {
    failures.push(dataset + (noisyLive ? ' must reach 90% Careful-or-above recall and at most 10% genuine red'
      : ' must reach 90% recall and at most 10% FPR'))
  }
  if (dataset === 'stage13-asr') {
    const genuineHandoffsAndMenus = /^stage13-asr-[3-8]-[456]$/u
    const genuineMisses = falseAlarms.filter(row => genuineHandoffsAndMenus.test(row.id))
    if (!liveGate && genuineMisses.length) failures.push('Genuine delivery/IVR red: ' + genuineMisses.map(row => row.id).join(', '))
  }
}
if (gatePath) writeFileSync(gatePath, JSON.stringify({
  passed: failures.length === 0, headsSha256, modelSha256, predictionsSha256: sha256(predictionsFile), failures, results,
  ...(liveGate && { variant: preset.variant, sourceSha256: preset.sourceSha256 }),
  ...(policyBytes && { policySha256: sha256(policyBytes) }),
}) + '\n', policyBytes ? { flag: 'wx' } : undefined)
if (failures.length) {
  console.error('\n' + failures.join('\n'))
  process.exitCode = 1
}
