import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { inspectCallWindow, LiveCallDecision } from '../src/detect/live-call.ts'
import { loadApprovedModel } from './score-texts.mjs'

const limitMs = 150_000
const stamp = String.raw`(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}`
const cueTime = new RegExp(`^(${stamp})[ \t]+-->[ \t]+(${stamp})(?:[ \t]|$)`, 'u')
const wordTime = new RegExp(`<(${stamp})>`, 'gu')
const entities = { amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: '' }
const milliseconds = value => Math.round(value.split(':').reduce((total, field) => total * 60 + Number(field), 0) * 1000)

function cueWords(lines, cutoff) {
  return lines.flatMap(line => {
    const parts = line.split(wordTime)
    return parts.flatMap((part, index) => {
      if (index % 2 || (index > 0 && milliseconds(parts[index - 1]) > cutoff)) return []
      const clean = part.replace(/<[^>]*>/gu, '').replace(/&(amp|lt|gt|nbsp|lrm|rlm);/gu, (_, name) => entities[name])
      return clean.trim().split(/\s+/u).filter(Boolean)
    })
  })
}

export function captionSegments(vtt, cutoff = limitMs) {
  const segments = []
  let previous = []
  let previousEnd = -Infinity
  for (const block of vtt.split(/\r?\n[ \t]*\r?\n/u)) {
    const lines = block.split(/\r?\n/u)
    const index = lines.findIndex(line => cueTime.test(line))
    if (index < 0 || /^(?:NOTE|STYLE|REGION)(?:\s|$)/u.test(lines[0])) continue
    const [, start, end] = cueTime.exec(lines[index])
    const startMs = milliseconds(start)
    const endMs = milliseconds(end)
    if (startMs >= cutoff) break
    const payload = lines.slice(index + 1)
    if (endMs > cutoff && !payload.some(line => line.split(wordTime).length > 1)) break
    const words = cueWords(payload, cutoff)
    let overlap = startMs <= previousEnd ? Math.min(previous.length, words.length) : 0
    while (overlap && !words.slice(0, overlap).every((word, i) => word === previous[previous.length - overlap + i])) overlap--
    const text = words.slice(overlap).join(' ')
    const ms = Math.min(endMs, cutoff)
    if (text && ms > (segments.at(-1)?.ms ?? -1)) segments.push({ ms, text })
    previous = words
    previousEnd = endMs
  }
  return segments
}

export async function replayCall(windows, model) {
  const live = new LiveCallDecision()
  const recent = []
  let peak = { level: 'safe', score: 0, rules: [] }
  let firstRedMs = null
  for (const { ms, text } of windows) {
    const context = recent.filter(segment => ms - segment.ms <= 60_000).map(segment => segment.text)
    const previous = context.at(-1)
    const prediction = await model.predictCall([...context, text])
    const risk = live.score(inspectCallWindow(text, prediction, 0, previous), ms, true, prediction.policy?.live)
    if (risk.score > peak.score) peak = risk
    if (risk.level === 'scam-likely') {
      firstRedMs = ms
      break
    }
    recent.push({ ms, text })
    if (recent.length > 2) recent.shift()
  }
  return { outcome: peak.level, firstRedMs,
    ruleIds: peak.rules.map(rule => rule.id), tacticHeads: peak.modelCategories ?? [] }
}

function summarize(results) {
  return Object.fromEntries(['scam', 'safe'].map(label => {
    const rows = results.filter(row => row.label === label)
    const reds = rows.filter(row => row.outcome === 'scam-likely')
    const careful = rows.filter(row => row.outcome === 'careful').length
    return [label, { total: rows.length, red: reds.length, careful, safe: rows.length - reds.length - careful,
      ruleBackedRed: reds.filter(row => row.ruleIds.length > 0).length }]
  }))
}

async function captionCalls(directory) {
  const names = (await readdir(directory)).filter(name => /^hi_.*\.vtt$/u.test(name)).sort()
  const files = new Map()
  for (const name of names) {
    const id = name.replace(/(?:\.hi(?:-orig)?)?\.vtt$/u, '')
    if (!files.has(id) || name.endsWith('.hi.vtt')) files.set(id, name)
  }
  if (!files.size) throw new Error('No Hindi caption files found in ' + basename(directory))
  return Promise.all([...files.entries()].map(async ([id, file]) => ({
    file, label: id.startsWith('hi_safe_') ? 'safe' : 'scam',
    windows: captionSegments(await readFile(join(directory, file), 'utf8')),
  })))
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { calls: { type: 'string', multiple: true }, bundle: { type: 'string' },
      sha256: { type: 'string' }, 'summary-only': { type: 'boolean' } },
  })
  if ((values.calls && positionals.length) || (!values.calls && !positionals.length)
    || (values.sha256 && values.calls?.length !== 1)) {
    throw new Error('Usage: node --experimental-strip-types scripts/eval-captions.mjs [--summary-only] [--bundle <dir>] <caption-dir> [...] or --calls <call.jsonl> [--sha256 <hash>]')
  }
  const sets = []
  for (const path of values.calls ?? []) {
    const bytes = await readFile(path)
    if (values.sha256 && createHash('sha256').update(bytes).digest('hex') !== values.sha256) throw new Error('Call set SHA-256 mismatch')
    const calls = bytes.toString('utf8').trimEnd().split(/\r?\n/u).map(line => {
      const { id, label, windows } = JSON.parse(line)
      return { file: id, label, windows }
    })
    sets.push({ name: basename(path), calls })
  }
  for (const directory of positionals) sets.push({ name: basename(resolve(directory)), calls: await captionCalls(directory) })
  const model = await loadApprovedModel(values.bundle)
  try {
    for (const { name, calls } of sets) {
      const results = []
      for (const { file, label, windows } of calls) {
        const result = { file, label, segments: windows.length, ...await replayCall(windows, model) }
        results.push(result)
        if (!values['summary-only']) process.stdout.write(JSON.stringify(result) + '\n')
      }
      process.stdout.write(JSON.stringify({ set: name, ...summarize(results) }) + '\n')
    }
  } finally {
    await model.release()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
