import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { Linter } from 'eslint'
import { expect, it } from 'vitest'
import { androidStrings } from '../scripts/android-strings'
import { predictScamProbability } from '../src/detect/model'
import { scoreTranscript, type SemanticPrediction } from '../src/detect/score'
import { getCallWindowExplanation, getModelCategoryExplanation, getRuleExplanation, type ExplanationLanguage } from '../src/i18n'
import { inspectCallWindow, LiveCallDecision } from '../src/detect/live-call'
import { calibratedCallFeatureNames, callProbability } from '../src/detect/call-aggregator'
import { semanticCallText } from '../src/detect/semantic-input'
import en from '../src/i18n/en.json'
import hi from '../src/i18n/hi.json'
import { androidScoringFixtures } from './fixtures/android-detect'

const messageFixtures = readFileSync(new URL('../data/message-probe.jsonl', import.meta.url), 'utf8')
  .trimEnd().split(/\r?\n/u).map((line): { id: string; text: string; lang: ExplanationLanguage } => JSON.parse(line))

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

it('applies the same calibrated result and model explanations on Android and web', () => {
  const bundle = readFileSync(new URL('../android/app/src/main/assets/detect.js', import.meta.url), 'utf8')
  const text = 'Private clip circulating, settle the complaint today.'
  const model: SemanticPrediction = {
    probability: 0.95, thresholds: { careful: 0.35, red: 0.92 },
    categories: [{ id: 'threats', probability: 0.85 }, { id: 'impersonation', probability: 0.75 }],
  }
  const vm = createContext({ text, semanticJson: JSON.stringify(model) })
  runInContext(bundle, vm)
  const expected = scoreTranscript(text, model)
  const result = JSON.parse(runInContext("JSON.stringify(CallGuardDetect.score(text, 'hi', semanticJson))", vm))
  expect(result).toEqual({
    ...expected,
    modelCategories: expected.modelCategories?.map(id => ({ id, explanation: getModelCategoryExplanation(id, 'hi') })),
  })
  const rulesOnly = JSON.parse(runInContext("JSON.stringify(CallGuardDetect.score(text, 'hi', null))", vm))
  expect(rulesOnly).toEqual(scoreTranscript(text))
})

it('matches the web notice cap and preserves a warning when the notice adds a request', () => {
  const bundle = readFileSync(new URL('../android/app/src/main/assets/detect.js', import.meta.url), 'utf8')
  const prediction: SemanticPrediction = {
    probability: .98, thresholds: { careful: .35, red: .85 },
    categories: [{ id: 'credentials', probability: .95 }],
  }
  const vm = createContext({ semanticJson: JSON.stringify(prediction) })
  runInContext(bundle, vm)
  const notice = 'Your savings account review is completed. No further action is needed.'
  for (const [text, level] of [[notice, 'safe'], [notice + ' Send us your password.', 'scam-likely']] as const) {
    const expected = scoreTranscript(text, prediction)
    const result = JSON.parse(runInContext(
      "JSON.stringify(CallGuardDetect.score(" + JSON.stringify(text) + ", 'en', semanticJson))", vm,
    ))
    expect(result).toMatchObject({ score: expected.score, level })
  }
})

it('accumulates separate native final segments and clears evidence on a capture restart', () => {
  const bundle = readFileSync(new URL('../android/app/src/main/assets/detect.js', import.meta.url), 'utf8')
  const model: SemanticPrediction = {
    probability: 0.7, thresholds: { careful: 0.35, red: 0.85 },
    categories: [{ id: 'threats', probability: 0.9 }],
    policy: { live: { count: 2, modelScore: 55, weakScore: 30, tacticThreshold: .94, weakMatch: false, splitRules: false } },
  }
  const vm = createContext({ semanticJson: JSON.stringify(model) })
  runInContext(bundle, vm)
  runInContext('Array.prototype.flatMap = Array.prototype.at = undefined', vm)
  const live = new LiveCallDecision()
  const score = (text: string, at: number, final: boolean, epoch: number) => {
    const expected = live.score(inspectCallWindow(text, model), at, final, model.policy?.live)
    const result = JSON.parse(runInContext(
      `JSON.stringify(CallGuardDetect.scoreCall(${JSON.stringify(text)}, 'en', semanticJson, ${at}, ${final}, ${epoch}))`, vm,
    ))
    expect(result).toEqual({ ...expected,
      rules: expected.rules.map(rule => ({ id: rule.id, explanation: getRuleExplanation(rule.id, 'en') })),
      modelCategories: expected.modelCategories?.map(id => ({ id, explanation: getModelCategoryExplanation(id, 'en') })),
      callEvidence: expected.callEvidence?.map(item => ({ ...item, explanation: getCallWindowExplanation(item, 'en') })),
    })
    return result
  }
  expect(score('First movement.', 1000, true, 1).level).toBe('careful')
  expect(score('Interim revision.', 1100, false, 1).level).toBe('careful')
  expect(score('Second movement.', 9000, true, 1).level).toBe('scam-likely')
  live.reset()
  expect(score('Fresh segment.', 11000, true, 2).level).toBe('careful')
  const split = runInContext("CallGuardDetect.scoreCall('tell me what it says', 'en', null, 12000, true, 2, 'your one time password')", vm)
  expect(split.rules).toContainEqual(expect.objectContaining({ id: 'sensitive-information-request' }))
})

it('replays the exported logistic call head identically on web and the Android bridge', () => {
  const bundle = readFileSync(new URL('../android/app/src/main/assets/detect.js', import.meta.url), 'utf8')
  const model: SemanticPrediction = { probability: .9, thresholds: { careful: .35, red: .8 },
    categories: [{ id: 'banking', probability: .9 }], policy: { aggregator: { version: 2, features: calibratedCallFeatureNames, minAction: .6, minSupport: .7,
      weights: calibratedCallFeatureNames.map(name => name === 'secondMax' ? 6 : 0), bias: -3, careful: .3, red: .7 } } }
  const vm = createContext({ model: JSON.stringify(model) })
  runInContext(bundle, vm)
  const web = new LiveCallDecision()
  const pieces = ['The drawer is open.', 'Now the next part.', 'I am calling from the police.',
    'For example, they say to repeat it.']
  expect(semanticCallText(pieces, 2)).toBe('I am calling from the police.\nFor example, they say to repeat it.')
  const levels = pieces.map((text, i) => {
    const previous = pieces[i - 1] ?? ''
    const ms = i * 4000
    const expected = web.score(inspectCallWindow(text, model, 0, previous), ms, true)
    const result = JSON.parse(runInContext(`JSON.stringify(CallGuardDetect.scoreCall(${JSON.stringify(text)}, 'en', model, ${ms}, true, 1, ${JSON.stringify(previous)}))`, vm))
    expect(result.level).toBe(expected.level)
    expect(result.callEvidence?.map((item: { window: number }) => item.window)).toEqual(expected.callEvidence?.map(item => item.window))
    return result.level
  })
  expect(levels).toEqual(['safe', 'careful', 'scam-likely', 'careful'])
  const fallback = runInContext("CallGuardDetect.scoreCallFallback('Your electricity will be disconnected today.', 'en')", vm)
  expect(fallback).toMatchObject({ level: 'careful', rules: [{ id: 'time-pressure' }, { id: 'service-shutoff' }] })
  expect(callProbability(web.prefix(4000, 2).values, model.policy!.aggregator!)).toBeCloseTo(0.9168273, 7)
  web.reset()
  const tacticModel: SemanticPrediction = { ...model, categories: [{ id: 'threats', probability: .9 }] }
  vm.model = JSON.stringify(tacticModel)
  for (const [ms, text] of [[1000, 'The page is ready.'], [8000, 'The next screen is open.']] as const) {
    const expected = web.score(inspectCallWindow(text, tacticModel), ms, true)
    const result = runInContext(`CallGuardDetect.scoreCall(${JSON.stringify(text)}, 'en', model, ${ms}, true, 2)`, vm)
    expect(result.level).toBe(ms === 8000 ? 'scam-likely' : 'safe')
    expect(result.callEvidence?.map((item: { window: number, tactics: string[] }) => [item.window, item.tactics]))
      .toEqual(expected.callEvidence?.map(item => [item.window, item.tactics]))
  }
})

it('ships a scorer that parses as ES2017 for the Android 8 WebView', () => {
  const bundle = readFileSync(new URL('../android/app/src/main/assets/detect.js', import.meta.url), 'utf8')
  const messages = new Linter().verify(bundle, {
    languageOptions: { ecmaVersion: 2017, sourceType: 'script' },
  })
  expect(messages).toEqual([])
})

it.each([['', en], ['-hi', hi]] as const)('ships generated Android resources for values%s', (suffix, copy) => {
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
