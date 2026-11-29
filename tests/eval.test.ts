import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { predictScamProbability } from '../src/detect/model'
import { categories, detectRules, patternLanguages, type PatternLanguage, type RuleId } from '../src/detect/rules'
import { SCAM_LIKELY_THRESHOLD, scoreTranscript } from '../src/detect/score'

type Call = {
  id: string
  lang: 'en' | 'hi' | 'te'
  text: string
  label: 'scam' | 'safe'
  categories: string[]
  source: string
}

const messageCategories = [
  'banking', 'courier', 'utilities', 'government', 'jobs-investment', 'prizes',
  'upi', 'impersonation', 'loans', 'obfuscated-support',
] as const

function isCall(value: unknown, allowedCategories: readonly string[]): value is Call {
  if (typeof value !== 'object' || value === null) return false
  const row = value as Record<string, unknown>
  return Object.keys(row).length === 6
    && typeof row.id === 'string' && /^[a-z0-9-]+$/u.test(row.id)
    && (row.lang === 'en' || row.lang === 'hi' || row.lang === 'te')
    && typeof row.text === 'string' && row.text.trim().length > 0
    && (row.label === 'scam' || row.label === 'safe')
    && Array.isArray(row.categories) && row.categories.length > 0
    && row.categories.every((category: unknown) =>
      allowedCategories.some((known) => known === category))
    && row.source === (row.label === 'scam' ? 'synthetic-from-public-reports' : 'synthetic-safe')
}

function loadCalls(file: 'test' | 'train' | 'paraphrase' | 'stage10-probe' | 'stage10-followup' | 'stage10-second' | 'message-probe'): Call[] {
  const lines = readFileSync(new URL('../data/' + file + '.jsonl', import.meta.url), 'utf8')
    .trimEnd().split(/\r?\n/u)

  return lines.map((line, index) => {
    const row: unknown = JSON.parse(line)
    if (!isCall(row, file === 'message-probe' ? messageCategories : categories)) {
      throw new Error('Invalid ' + file + '.jsonl row at line ' + (index + 1))
    }
    return row
  })
}

function script({ lang, text }: Call): PatternLanguage {
  if (lang === 'hi') return /\p{Script=Devanagari}/u.test(text) ? 'hi-deva' : 'hi-latn'
  if (lang === 'te') return /\p{Script=Telugu}/u.test(text) ? 'te-telu' : 'te-latn'
  return 'en'
}

const labels: Record<PatternLanguage, string> = {
  en: 'English',
  'hi-latn': 'Hindi (romanised)',
  'hi-deva': 'Hindi (Devanagari)',
  'te-latn': 'Telugu (romanised)',
  'te-telu': 'Telugu (Telugu script)',
}

const evaluation = loadCalls('test')
const training = loadCalls('train')
const paraphrases = loadCalls('paraphrase')
const stage10Probe = loadCalls('stage10-probe')
const stage10Followup = loadCalls('stage10-followup')
const stage10Second = loadCalls('stage10-second')
const messageProbe = loadCalls('message-probe')
const paraphraseCategories = ['threats', 'advance-fee', 'money-transfer'] as const
const finalCueFamilies = {
  'third-party-payment': ['emergency-transfer'],
  'clearance-fee': ['upfront-fee'],
  'task-withdrawal': ['upfront-fee'],
  'relative-secrecy': ['secrecy-demand'],
  'parcel-case-video': ['illegal-parcel-claim', 'legal-threat', 'video-call-control'],
} as const satisfies Record<string, readonly RuleId[]>
type ScoreMode = 'rulesOnly' | 'combined'
type EvaluatedCall = Call & Record<ScoreMode, ReturnType<typeof scoreTranscript>>
type Group = [string, readonly EvaluatedCall[]]

function metrics(rows: readonly EvaluatedCall[], mode: ScoreMode) {
  const scams = rows.filter(({ label }) => label === 'scam')
  const safe = rows.filter(({ label }) => label === 'safe')
  const scamRed = scams.filter(row => row[mode].score >= SCAM_LIKELY_THRESHOLD).length
  const safeRed = safe.filter(row => row[mode].score >= SCAM_LIKELY_THRESHOLD).length
  return {
    scams: scams.length,
    safe: safe.length,
    scamRed,
    safeRed,
    recall: scamRed / scams.length,
    falsePositiveRate: safeRed / safe.length,
  }
}

const percent = (rate: number) => Number.isNaN(rate) ? 'n/a' : (rate * 100).toFixed(1) + '%'

function table(header: string, groups: readonly Group[]): string[] {
  return [
    '| ' + header + ' | Scam calls | Scam red | Recall | Safe calls | Safe red | FPR |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...groups.map(([label, rows]) => {
      const result = metrics(rows, 'combined')
      return '| ' + [
        label, result.scams, result.scamRed, percent(result.recall),
        result.safe, result.safeRed, percent(result.falsePositiveRate),
      ].join(' | ') + ' |'
    }),
  ]
}

function comparison(groups: readonly Group[]): string[] {
  return [
    '| Language and script | Rules only recall | Rules only FPR | Rules plus model recall | Rules plus model FPR |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...groups.map(([label, rows]) => {
      const rules = metrics(rows, 'rulesOnly')
      const combined = metrics(rows, 'combined')
      return '| ' + [
        label,
        percent(rules.recall) + ' (' + rules.scamRed + '/' + rules.scams + ')',
        percent(rules.falsePositiveRate) + ' (' + rules.safeRed + '/' + rules.safe + ')',
        percent(combined.recall) + ' (' + combined.scamRed + '/' + combined.scams + ')',
        percent(combined.falsePositiveRate) + ' (' + combined.safeRed + '/' + combined.safe + ')',
      ].join(' | ') + ' |'
    }),
  ]
}

function report(title: string, calls: readonly Call[], reportCategories: readonly string[] = categories) {
  const results = calls.map((call): EvaluatedCall => ({
    ...call,
    rulesOnly: scoreTranscript(call.text),
    combined: scoreTranscript(call.text, predictScamProbability(call.text)),
  }))
  const red = results.filter(({ combined }) => combined.score >= SCAM_LIKELY_THRESHOLD)
  const careful = results.filter(({ label, combined }) => label === 'safe' && combined.level === 'careful')
  const missed = results.filter(({ label, combined }) => label === 'scam' && combined.score < SCAM_LIKELY_THRESHOLD)
  const falseAlarms = red.filter(({ label }) => label === 'safe')
  const ids = (rows: readonly EvaluatedCall[]) => rows.map(({ id }) => id).join(', ') || 'none'

  const output = [
    title, '',
    ...comparison([
      ['Overall', results],
      ...patternLanguages.map((language): Group =>
        [labels[language], results.filter((call) => script(call) === language)]),
    ]),
    '',
    'Rules plus model by category', '',
    ...table('Category', reportCategories.map((category): Group =>
      [category, results.filter((call) => call.categories.includes(category))]).filter(([, rows]) => rows.length)),
    '',
    'Safe calls in Careful (rules plus model): ' + careful.length,
    '',
    'Misclassified IDs (missed scams): ' + ids(missed),
    '',
    'Misclassified IDs (false alarms): ' + ids(falseAlarms),
  ].join('\n') + '\n'

  process.stdout.write(output + '\n')
  return { title, output, red, ...metrics(results, 'combined') }
}

const expectedPerLabel: Record<PatternLanguage, number> = {
  en: 25, 'hi-latn': 25, 'hi-deva': 15, 'te-latn': 12, 'te-telu': 13,
}

describe('scam detection evaluation', () => {
  it('keeps 180 evaluation calls distinct from the training calls', () => {
    expect(evaluation).toHaveLength(180)
    expect(training.length).toBeGreaterThanOrEqual(150)
    const heldOutSets = [...evaluation, ...paraphrases, ...stage10Probe, ...stage10Followup, ...stage10Second, ...messageProbe]
    const all = [...heldOutSets, ...training]
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length)
    const normalized = ({ text }: Call) => text.normalize('NFKC').trim().toLowerCase()
    const heldOut = heldOutSets.map(normalized)
    const texts = new Set(heldOut)
    expect(texts.size).toBe(heldOut.length)
    expect(training.some(row => texts.has(normalized(row)))).toBe(false)
    for (const language of patternLanguages) {
      for (const label of ['scam', 'safe']) {
        const inGroup = (call: Call) => script(call) === language && call.label === label
        expect(evaluation.filter(inGroup)).toHaveLength(expectedPerLabel[language])
        expect(training.some(inGroup)).toBe(true)
      }
    }
  })

  it('keeps the independent message probe balanced across its ten categories', () => {
    expect(messageProbe).toHaveLength(90)
    expect(messageProbe.every(row => row.categories.length === 1)).toBe(true)
    for (const category of messageCategories) {
      const rows = messageProbe.filter(row => row.categories.includes(category))
      expect(rows.filter(row => row.label === 'scam'), category).toHaveLength(5)
      expect(rows.filter(row => row.label === 'safe'), category).toHaveLength(4)
    }
    expect(new Set(messageProbe.map(script))).toEqual(new Set(patternLanguages))
  })

  it('keeps at least eight independent scam and genuine paraphrases per rule family', () => {
    for (const category of paraphraseCategories) {
      const family = paraphrases.filter(call => call.categories.includes(category))
      for (const label of ['scam', 'safe']) {
        const rows = family.filter(call => call.label === label)
        expect(rows.length).toBeGreaterThanOrEqual(8)
        expect(new Set(rows.map(script))).toEqual(new Set(patternLanguages))
      }
    }
  })

  for (const [family, expected] of Object.entries(finalCueFamilies)) {
    it(`checks the ${family} cues and near misses in every language form`, () => {
      const rows = paraphrases.filter(call => call.id.startsWith(`paraphrase-s7final-${family}-`))
      for (const label of ['scam', 'safe']) {
        const examples = rows.filter(row => row.label === label)
        expect(new Set(examples.map(script))).toEqual(new Set(patternLanguages))
        for (const { id, text } of examples) {
          const hits = detectRules(text).map(rule => rule.id)
          for (const rule of expected) {
            if (label === 'scam') expect(hits, id).toContain(rule)
            else expect(hits, id).not.toContain(rule)
          }
        }
      }
    })
  }

  it('meets the 90% recall and 10% false-positive limits on the held-out sets', () => {
    const reports = [
      report('Evaluation set', evaluation),
      report('Paraphrase challenge', paraphrases),
      report('Stage 10 probe and variants', stage10Probe),
      report('Stage 10 follow-up', stage10Followup),
      report('Stage 10 second-probe characterization', stage10Second),
    ]
    const messages = report('Stage 12 message probe', messageProbe, messageCategories)
    reports.push(messages)
    if (process.env.CALLGUARD_EVAL_REPORT) {
      writeFileSync(process.env.CALLGUARD_EVAL_REPORT, reports.map(({ output }) => output).join('\n'))
    }
    for (const { title, red, recall, falsePositiveRate } of reports) {
      expect(recall, title).toBeGreaterThanOrEqual(0.90)
      expect(falsePositiveRate, title).toBeLessThanOrEqual(0.10)
      expect(red.every(({ combined }) => combined.rules.length > 0)).toBe(true)
    }
    expect(messages.safeRed, messages.title).toBe(0)
  }, 30_000)

  it.each([
    ['stage10-en-probe-telecom-scam', ['telecom-block-ivr']],
    ['stage10-hi-probe-refund-scam', ['mistaken-payment-return']],
    ['stage10-hi-probe-cbi-scam', ['video-call-control', 'secrecy-demand']],
  ] as const)('closes the original gap for %s', (id, expected) => {
    const result = scoreTranscript(stage10Probe.find(call => call.id === id)!.text)
    expect(result.level).toBe('scam-likely')
    expect(result.rules.map(rule => rule.id)).toEqual(expect.arrayContaining([...expected]))
  })

  it.each([
    ['refund', ['mistaken-payment-return']],
    ['ivr', ['telecom-block-ivr']],
    ['cbi', ['official-impersonation', 'video-call-control']],
  ] as const)('catches follow-up %s scams in all five forms', (tactic, expected) => {
    const rows = stage10Followup.filter(({ id, label }) => label === 'scam' && id.endsWith(`-${tactic}-scam`))
    expect(new Set(rows.map(script))).toEqual(new Set(patternLanguages))
    for (const { id, text } of rows) {
      const result = scoreTranscript(text)
      expect(result.level, id).toBe('scam-likely')
      expect(result.rules.map(rule => rule.id), id).toEqual(expect.arrayContaining([...expected]))
    }
  })

  it('reports training set performance for information', () => {
    report('Training set (informational)', training)
  }, 30_000)

  it.each([
    ['refund', ['mistaken-payment-return']],
    ['telecom', ['telecom-misuse-cutoff']],
    ['cbi', ['official-impersonation', 'video-call-control']],
    ['power', ['service-shutoff']],
  ] as const)('checks the second-probe %s scenarios in all five forms', (tactic, expected) => {
    for (const label of ['scam', 'safe'] as const) {
      const rows = stage10Second.filter(({ id }) => id.endsWith(`-${tactic}-${label}`))
      expect(new Set(rows.map(script))).toEqual(new Set(patternLanguages))
      for (const { id, text } of rows) {
        const result = scoreTranscript(text, predictScamProbability(text))
        const hits = result.rules.map(rule => rule.id)
        if (label === 'scam') {
          expect(result.level, id).toBe('scam-likely')
          expect(hits, id).toEqual(expect.arrayContaining([...expected]))
        } else {
          expect(result.level, id).toBe('safe')
          for (const rule of expected) expect(hits, id).not.toContain(rule)
        }
      }
    }
  })
})
