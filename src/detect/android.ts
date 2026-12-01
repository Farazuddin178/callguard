import { predictScamProbability } from './model'
import { scoreTranscript, semanticCategories, type RiskResult, type SemanticPrediction } from './score'
import { inspectCallWindow, LiveCallDecision, scoreLiveFallback } from './live-call'
import { getCallWindowExplanation, getModelCategoryExplanation, getRuleExplanation, type ExplanationLanguage } from '../i18n'

function readPrediction(json: string): SemanticPrediction | undefined {
  try {
    const value: SemanticPrediction = JSON.parse(json)
    if (typeof value.probability !== 'number' || !Number.isFinite(value.probability)
      || !Number.isFinite(value.thresholds?.careful) || !Number.isFinite(value.thresholds?.red)
      || !Array.isArray(value.categories) || !value.categories.length
      || !value.categories.every(category => category && semanticCategories.includes(category.id)
        && Number.isFinite(category.probability))) return undefined
    return value
  } catch {
    return undefined
  }
}

export function score(text: string, lang: ExplanationLanguage, semanticJson?: string | null) {
  const model = semanticJson === null ? 0
    : (semanticJson ? readPrediction(semanticJson) : undefined) ?? predictScamProbability(text)
  return explain(scoreTranscript(text, model), lang)
}

export function scoreCallFallback(text: string, lang: ExplanationLanguage) {
  return explain(scoreLiveFallback(text, predictScamProbability(text)), lang)
}

const live = new LiveCallDecision()
let epoch: number | undefined

export function scoreCall(text: string, lang: ExplanationLanguage, semanticJson: string | null | undefined,
  at: number, finalized: boolean, captureEpoch: number, previous = '') {
  if (epoch !== captureEpoch) {
    live.reset()
    epoch = captureEpoch
  }
  const model = typeof semanticJson === 'string' ? readPrediction(semanticJson) : semanticJson
  return explain(live.score(inspectCallWindow(text, model, model ? 0 : predictScamProbability(text), previous), at, finalized,
    model?.policy?.live), lang)
}

function explain(result: RiskResult, lang: ExplanationLanguage) {
  return {
    score: result.score,
    level: result.level,
    rules: result.rules.map(({ id }) => ({ id, explanation: getRuleExplanation(id, lang) })),
    ...(result.modelEscalated && { modelEscalated: true }),
    ...(result.modelCategories && {
      modelCategories: result.modelCategories.map(id => ({ id, explanation: getModelCategoryExplanation(id, lang) })),
    }),
    ...(result.callEvidence && { callEvidence: result.callEvidence.map(item => ({ window: item.window,
      ruleIds: item.ruleIds, tactics: item.tactics, explanation: getCallWindowExplanation(item, lang) })) }),
  }
}
