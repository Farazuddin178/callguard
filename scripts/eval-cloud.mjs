import { readFile } from 'node:fs/promises'
import { register } from 'node:module'
import { parseArgs } from 'node:util'
import { cloudExcerpt, CLOUD_CONFIDENCE, CLOUD_TIMEOUT } from '../src/cloud/privacy.ts'
import { CloudPolicy } from '../src/cloud/policy.ts'
import { predictScamProbability } from '../src/detect/model.ts'
import { scoreTranscript } from '../src/detect/score.ts'

async function evaluate() {
  const { values } = parseArgs({ options: { 'key-env': { type: 'string' }, set: { type: 'string' } } })
  if (!values['key-env'] || !values.set) throw new Error()
  const key = process.env[values['key-env']]?.trim()
  if (!key) throw new Error()
  register('./eval-cloud-loader.mjs', import.meta.url)
  const [{ askOpenAI, CLOUD_PROMPT, DEFAULT_CLOUD_MODEL }, { cloudSchema }] = await Promise.all([
    import('./cloud-openai.ts'),
    import('../src/cloud/response.ts'),
  ])
  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_CLOUD_MODEL
  const rows = (await readFile(values.set, 'utf8')).split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line))
  const counts = { scam: 0, scamRed: 0, genuine: 0, genuineRed: 0, cloudCalls: 0, cloudErrors: 0, estimatedTokens: 0 }
  const times = []
  async function ask(text, lang) {
    const excerpt = cloudExcerpt(text)
    if (!excerpt) return false
    counts.cloudCalls++
    const start = performance.now()
    let result
    try {
      result = await askOpenAI(key, model, excerpt, lang, AbortSignal.timeout(CLOUD_TIMEOUT))
    } catch {
      // An unavailable second opinion preserves the local result.
    }
    if (!result) counts.cloudErrors++
    counts.estimatedTokens += result?.tokens || Math.ceil((CLOUD_PROMPT.length + JSON.stringify(cloudSchema).length + excerpt.length) / 4)
    times.push(performance.now() - start)
    return result?.answer.verdict === 'scam' && result.answer.confidence >= CLOUD_CONFIDENCE
  }

  for (const row of rows) {
    if (!['safe', 'scam'].includes(row.label) || typeof row.lang !== 'string') throw new Error()
    const lang = row.lang === 'en' ? 'en' : 'hi'
    let red = false
    if (Array.isArray(row.windows)) {
      const policy = new CloudPolicy()
      let recent = []
      let peak = scoreTranscript('')
      let previous = -Infinity
      for (const [index, { ms, text }] of row.windows.entries()) {
        if (!Number.isFinite(ms) || ms < previous || typeof text !== 'string') throw new Error()
        const at = Math.max(ms, previous + .001)
        previous = at
        if (!text.trim()) continue
        recent = [...recent.filter(segment => at - segment.at <= 60_000), { at, text }]
        const window = recent.map(segment => segment.text.trim()).join(' ').slice(-2400)
        const scored = scoreTranscript(window, predictScamProbability(window))
        if (scored.score > peak.score) peak = scored
        policy.record(at, peak.level)
        red = peak.level === 'scam-likely' ||
          (policy.take(at, index + 1, peak.level, false) && await ask(recent.map(segment => segment.text).join(' '), lang))
        if (red) break
      }
    } else if (typeof row.text === 'string') {
      red = await ask(row.text, lang)
    } else throw new Error()
    if (row.label === 'scam') {
      counts.scam++
      if (red) counts.scamRed++
    } else {
      counts.genuine++
      if (red) counts.genuineRed++
    }
  }
  times.sort((a, b) => a - b)
  const middle = Math.floor(times.length / 2)
  const medianMs = times.length ? Math.round((times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2) : null
  console.log(JSON.stringify({ ...counts, recall: counts.scam ? counts.scamRed / counts.scam : null,
    genuineRedRate: counts.genuine ? counts.genuineRed / counts.genuine : null, medianMs }))
}

try {
  await evaluate()
} catch {
  console.error('Cloud evaluation requires a valid JSONL set and a configured key environment variable.')
  process.exitCode = 1
}
