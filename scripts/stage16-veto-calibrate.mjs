import { readFileSync, writeFileSync } from 'node:fs'
import { inspectCallWindow, LiveCallDecision } from '../src/detect/live-call.ts'

const [callsPath, forecastsPath, output] = process.argv.slice(2)
if (!output) throw new Error('Expected synthetic validation calls, paired forecasts and policy output')
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const calls = read(callsPath)
const forecasts = read(forecastsPath)
function calibrate(candidate) {
  const byId = new Map(candidate.validation.map(row => [row.id, row.windows]))
  const groups = new Map()
  for (const call of calls) {
    const live = new LiveCallDecision()
    const predicted = byId.get(call.id)
    if (predicted?.length !== call.windows.length) throw new Error('Missing synthetic validation predictions')
    let previous = ''
    let lastMs = -Infinity
    let confidence = Infinity
    for (const [index, { ms, text }] of call.windows.entries()) {
      const model = { ...predicted[index], thresholds: forecasts.thresholds, policy: forecasts.main }
      const window = inspectCallWindow(text, model, 0, ms - lastMs <= 60_000 ? previous : '')
      const result = live.score(window, ms, true)
      if (result.level === 'scam-likely') {
        confidence = Math.min(confidence, result.rules.length ? 0 : live.genuineConfidence(ms) ?? 0)
      }
      previous = text
      lastMs = ms
    }
    const group = call.group ?? call.id
    const before = groups.get(group)
    groups.set(group, { label: call.label, confidence: Math.min(before?.confidence ?? Infinity, confidence) })
  }
  const rows = [...groups.values()]
  function counts(cutoff) {
    return { scam: rows.filter(row => row.label === 'scam').length,
      genuine: rows.filter(row => row.label === 'safe').length,
      scamRed: rows.filter(row => row.label === 'scam' && row.confidence < cutoff).length,
      genuineRed: rows.filter(row => row.label === 'safe' && row.confidence < cutoff).length }
  }
  const main = counts(Infinity)
  const thresholds = [...new Set([.5, 1, ...rows.map(row => row.confidence).filter(p => p >= .5 && p <= 1)])]
  const allowed = thresholds.map(confidence => ({ confidence, result: counts(confidence) }))
    .filter(({ result }) => result.scamRed >= main.scamRed - 2)
  allowed.sort((a, b) => a.result.genuineRed - b.result.genuineRed || b.result.scamRed - a.result.scamRed || b.confidence - a.confidence)
  const chosen = allowed[0]
  return chosen && { confidence: chosen.confidence, head: candidate.head, validationMain: main, validationVeto: chosen.result }
}

const candidates = forecasts.candidates.map(calibrate).filter(Boolean)
candidates.sort((a, b) => a.validationVeto.genuineRed - b.validationVeto.genuineRed
  || b.validationVeto.scamRed - a.validationVeto.scamRed || a.head.segments - b.head.segments)
const chosen = candidates[0]
if (!chosen) throw new Error('No synthetic operating point preserves recall within two calls')
const comparisons = candidates.map(({ head, confidence, validationVeto }) => ({ segments: head.segments, confidence, ...validationVeto }))
const policy = { ...chosen, comparisons }
writeFileSync(output, JSON.stringify(policy) + '\n', { flag: 'wx' })
process.stdout.write(JSON.stringify({ segments: chosen.head.segments, confidence: chosen.confidence,
  validationMain: chosen.validationMain, validationVeto: chosen.validationVeto, comparisons }) + '\n')
