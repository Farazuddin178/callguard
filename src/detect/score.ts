import { categories, detectRules, isBareLink, isSelfContainedBankNotice, isSelfContainedNotice, type RuleHit, type RuleId } from './rules.ts'
import type { CallAggregator } from './call-aggregator.ts'

export const CAREFUL_THRESHOLD = 30
export const SCAM_LIKELY_THRESHOLD = 70
const MAX_MODEL_POINTS = 20
const AGREEMENT_POINTS = 10

// A request that alone enables theft (a secret, remote control, a diverted
// payment or an advance fee) can reach red on its own. So can digital arrest
// and a personalised claim that a parcel contains contraband. Other signals
// need corroboration. An authority claim plus a legal threat, or a service
// shutoff plus a payment link or urgency, is enough to reach red. A same-day
// deadline on an impending shutoff supplies urgency, as does pressure to call
// a number right away. Past outages and routine maintenance do not supply
// deadline urgency. Multiple shutoff claims still count as one shutoff rule.

export type RiskLevel = 'safe' | 'careful' | 'scam-likely'

export const semanticCategories = [
  ...categories, 'banking', 'courier', 'utilities', 'government', 'jobs-investment',
  'prizes', 'upi', 'loans', 'obfuscated-support',
] as const
export type SemanticCategory = (typeof semanticCategories)[number]
export type SemanticPrediction = {
  probability: number
  genuineProbability?: number
  categories: { id: SemanticCategory; probability: number }[]
  thresholds: { careful: number; red: number }
  policy?: SemanticPolicy
}

export type SemanticPolicy = {
  tacticThreshold?: number
  accumulation?: { count: number; recent: number; minScore: number }
  live?: LiveCallPolicy
  aggregator?: CallAggregator
  genuineVeto?: { confidence: number }
}

export type LiveCallPolicy = {
  count: number
  modelScore: number
  weakScore: number
  tacticThreshold: number
  weakMatch: boolean
  splitRules: boolean
}

const tacticPairs: readonly (readonly [SemanticCategory, SemanticCategory])[] = [
  ['impersonation', 'isolation'], ['impersonation', 'threats'],
  ['remote-access', 'credentials'], ['money-transfer', 'impersonation'],
  ['money-transfer', 'threats'], ['advance-fee', 'urgency'],
]

export function agreeingTactics(model: SemanticPrediction, threshold = model.policy?.tacticThreshold): SemanticCategory[] {
  if (threshold === undefined || !(threshold > 0 && threshold <= 1)
    || !(model.probability >= model.thresholds.careful && model.probability <= 1)) return []
  const confident = new Set(model.categories.filter(tactic => tactic.probability >= threshold).map(tactic => tactic.id))
  for (const [first, second] of tacticPairs) {
    if (confident.has(first) && confident.has(second)) return [first, second]
  }
  return []
}

export type RiskResult = {
  score: number
  level: RiskLevel
  rules: RuleHit[]
  modelCategories?: SemanticCategory[]
  modelEscalated?: true
  noticeReducedRisk?: true
  callEvidence?: { window: number; ruleIds: RuleId[]; tactics: SemanticCategory[] }[]
}

export function binaryScore({ probability, thresholds: { careful, red } }: SemanticPrediction): number {
  if (!Number.isFinite(probability) || probability <= 0 || !(careful > 0 && careful < red && red <= 1)) return 0
  if (probability < careful) return Math.min(29, Math.floor(probability / careful * CAREFUL_THRESHOLD))
  if (probability < red) return Math.min(69, CAREFUL_THRESHOLD + Math.floor((probability - careful) / (red - careful) * 40))
  if (red === 1) return SCAM_LIKELY_THRESHOLD
  return Math.min(100, SCAM_LIKELY_THRESHOLD + Math.floor((probability - red) / (1 - red) * 30))
}

export function semanticScore(model: SemanticPrediction): number {
  const binary = binaryScore(model)
  return binary >= CAREFUL_THRESHOLD && agreeingTactics(model).length
    ? Math.max(binary, SCAM_LIKELY_THRESHOLD) : binary
}

export function scoreTranscript(
  transcript: string,
  model: number | SemanticPrediction = 0,
  includeSpans = false,
  rules = detectRules(transcript, includeSpans),
  liveFallback = false,
): RiskResult {
  const link = rules.find(rule => rule.id === 'link-request')
  const callback = rules.find(rule => rule.id === 'callback-request')
  // The sender can offer two ways to reach the same destination.
  const repeatedRoute = link && callback ? Math.min(link.weight, callback.weight) : 0
  const rulePoints = rules.reduce((total, rule) => total + rule.weight, 0) - repeatedRoute
  const hasDeadlineAndRoute = (link || callback) && rules.some(rule => rule.id === 'time-pressure')
  const ruleFloor = hasDeadlineAndRoute ? SCAM_LIKELY_THRESHOLD : 0
  let score: number
  let modelCategories: SemanticCategory[] = []
  let modelEscalated = false
  if (typeof model === 'number') {
    const probability = Number.isFinite(model) ? Math.min(1, Math.max(0, model)) : 0
    score = Math.min(100, Math.max(ruleFloor, rulePoints + Math.round(probability * MAX_MODEL_POINTS)))
  } else {
    const binary = binaryScore(model)
    const agreed = binary >= CAREFUL_THRESHOLD ? agreeingTactics(model) : []
    const escalated = binary < SCAM_LIKELY_THRESHOLD && agreed.length > 0
    const modelScore = escalated ? SCAM_LIKELY_THRESHOLD : binary
    const ranked = model.categories.filter(category => Number.isFinite(category.probability))
      .sort((a, b) => b.probability - a.probability)
    const matched = ranked.some(category => category.probability >= 0.5
      && rules.some(rule => rule.category === category.id))
    const maxScore = Math.max(ruleFloor, rulePoints, modelScore)
    // Agreement can strengthen a warning within its tier. Red requires either
    // calibrated model confidence or sufficient rule evidence on its own.
    score = Math.min(maxScore >= SCAM_LIKELY_THRESHOLD ? 100 : 69,
      maxScore + (modelScore >= CAREFUL_THRESHOLD && matched ? AGREEMENT_POINTS : 0))
    if (escalated) {
      modelCategories = agreed
      modelEscalated = true
    } else if (score >= CAREFUL_THRESHOLD && !rules.length) {
      modelCategories = ranked.filter((category, index) => index === 0 || category.probability >= 0.5)
        .slice(0, 3).map(({ id }) => id)
    }
  }
  const bareLink = link && rules.length === 1 && isBareLink(transcript)
  if (bareLink) score = Math.max(score, CAREFUL_THRESHOLD)
  if (score >= SCAM_LIKELY_THRESHOLD
    && !rules.some(rule => rule.weight >= SCAM_LIKELY_THRESHOLD)
    && (bareLink || liveFallback && isSelfContainedBankNotice(transcript))) {
    score = SCAM_LIKELY_THRESHOLD - 1
    modelCategories = []
    modelEscalated = false
  }
  const noticeReducedRisk = !liveFallback && score >= CAREFUL_THRESHOLD && !rules.length
    && isSelfContainedNotice(transcript)
  if (noticeReducedRisk) {
    score = CAREFUL_THRESHOLD - 1
    modelCategories = []
    modelEscalated = false
  }
  const level = score >= SCAM_LIKELY_THRESHOLD ? 'scam-likely'
    : score >= CAREFUL_THRESHOLD ? 'careful'
      : 'safe'

  return { score, level, rules, ...(modelCategories.length ? { modelCategories } : {}),
    ...(modelEscalated && { modelEscalated: true as const }),
    ...(noticeReducedRisk && { noticeReducedRisk: true as const }) }
}
