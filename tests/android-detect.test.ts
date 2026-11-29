import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { Linter } from 'eslint'
import { expect, it } from 'vitest'
import { androidStrings } from '../scripts/android-strings'
import { predictScamProbability } from '../src/detect/model'
import { scoreTranscript } from '../src/detect/score'
import { getRuleExplanation } from '../src/i18n'
import en from '../src/i18n/en.json'
import hi from '../src/i18n/hi.json'
import te from '../src/i18n/te.json'
import { androidScoringFixtures } from './fixtures/android-detect'

const messageFixtures = readFileSync(new URL('../data/message-probe.jsonl', import.meta.url), 'utf8')
  .trimEnd().split(/\r?\n/u).map((line): { id: string; text: string; lang: 'en' | 'hi' | 'te' } => JSON.parse(line))

it('returns the web score and localized explanations through the Android evaluation interface', () => {
  const bundle = readFileSync(new URL('../android/app/src/main/assets/detect.js', import.meta.url), 'utf8')
  const vm = createContext({})
  runInContext(`
    Array.prototype.flatMap = undefined
    String.prototype.matchAll = undefined
    String.prototype.replaceAll = undefined
    Intl.Segmenter = undefined
  `, vm)
  expect(runInContext(bundle + "\n; 'ready'", vm)).toBe('ready')
  for (const { id, text, lang } of [...androidScoringFixtures, ...messageFixtures]) {
    const result = JSON.parse(runInContext(
      `JSON.stringify(CallGuardDetect.score(${JSON.stringify(text)}, ${JSON.stringify(lang)}))`, vm,
    ))
    const expected = scoreTranscript(text, predictScamProbability(text))
    expect(result, id).toEqual({
      score: expected.score,
      level: expected.level,
      rules: expected.rules.map(rule => ({ id: rule.id, explanation: getRuleExplanation(rule.id, lang) })),
    })
  }
}, 20_000)

it('ships a scorer that parses as ES2017 for the Android 8 WebView', () => {
  const bundle = readFileSync(new URL('../android/app/src/main/assets/detect.js', import.meta.url), 'utf8')
  const messages = new Linter().verify(bundle, {
    languageOptions: { ecmaVersion: 2017, sourceType: 'script' },
  })
  expect(messages).toEqual([])
})

it.each([['', en], ['-hi', hi], ['-te', te]] as const)('ships generated Android resources for values%s', (suffix, copy) => {
  const xml = readFileSync(new URL(`../android/app/src/main/res/values${suffix}/strings.xml`, import.meta.url), 'utf8')
  expect(xml).not.toMatch(/\?{3,}|\uFFFD/u)
  expect(xml.replaceAll('\r\n', '\n')).toBe(androidStrings(copy))
})

it('escapes Android quotes, line breaks, backslashes and XML entities without changing the download format', () => {
  const ui = { ...en.ui, guard: 'Say "a & b" < 3.\nDon\'t add \\.' }
  const xml = androidStrings({ ui })
  expect(xml).toContain(String.raw`"Say \"a &amp; b\" &lt; 3.\nDon't add \\."`)
  expect(xml).toContain('<string name="android_model_download">"Download speech model (%1$d MB)"</string>')
})
