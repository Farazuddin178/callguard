import { readFileSync, writeFileSync } from 'node:fs'
import { calibratedCallFeatureNames } from '../src/detect/call-aggregator.ts'
import { inspectCallWindow, LiveCallDecision } from '../src/detect/live-call.ts'

const [training, validation, forecasts, output] = process.argv.slice(2)
if (!output) throw new Error('Expected training calls, validation calls, forecasts and output')
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const calls = { train: read(training), validation: read(validation) }
const modes = {}
for (const [count, splitPredictions] of Object.entries(read(forecasts))) {
  modes[count] = Object.fromEntries(Object.entries(calls).map(([split, rows]) => {
    const byId = new Map(splitPredictions[split].map(row => [row.id, row.windows]))
    return [split, rows.map(call => {
      const live = new LiveCallDecision()
      const predicted = byId.get(call.id)
      if (predicted?.length !== call.windows.length) throw new Error('Missing predictions for ' + call.id)
      let previous = ''
      let lastMs = -Infinity
      let actionableAt = -Infinity
      const prefixes = call.windows.map(({ ms, text, label }, index) => {
        if (call.label === 'scam' && (label ? label === 'scam' : index >= Math.floor(call.windows.length / 3))) actionableAt = ms
        const model = { ...predicted[index], thresholds: { careful: .25, red: .7 } }
        const window = inspectCallWindow(text, model, 0, ms - lastMs <= 60_000 ? previous : '')
        live.score(window, ms, true)
        previous = text
        lastMs = ms
        return { ...live.prefix(ms, 2), strong: window.rules.some(rule => rule.strongCall),
          actionable: ms - actionableAt <= 60_000 }
      })
      return { id: call.id, group: call.group ?? call.id, script: call.script, label: call.label, prefixes }
    })]
  }))
}
writeFileSync(output, JSON.stringify({ features: calibratedCallFeatureNames, modes }) + '\n')
