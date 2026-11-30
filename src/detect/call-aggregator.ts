import type { RuleHit } from './rules.ts'
import type { SemanticPrediction } from './score.ts'

export const callFeatureNames = [
  'max', 'secondMax', 'above35', 'above60', 'above80', 'mean', 'strongRules', 'weakRules', 'tacticGroups',
  'advice', 'negation', 'reports', 'cleanMax', 'cleanSecond', 'current', 'recentMean', 'currentAdvice',
  'currentNegation', 'currentReport', 'ruleGroups', 'modeledWindows',
] as const

export type CallAggregator = {
  version: 1
  features: readonly string[]
  weights: readonly number[]
  bias: number
  careful: number
  red: number
}

type Observation = {
  rules: readonly RuleHit[]
  model?: SemanticPrediction | null
  advice: boolean
  negation: boolean
  reported: boolean
}

export function validCallAggregator(policy: CallAggregator) {
  return policy.version === 1 && policy.features?.length === callFeatureNames.length
    && callFeatureNames.every((name, index) => policy.features[index] === name)
    && policy.weights?.length === callFeatureNames.length && policy.weights.every(Number.isFinite)
    && Number.isFinite(policy.bias) && policy.careful >= 0 && policy.careful < policy.red && policy.red <= 1
}

export function callPrefix(windows: readonly Observation[]) {
  const probs: number[] = []
  const clean: number[] = []
  const strongRules = new Set<string>()
  const weakRules = new Set<string>()
  const groups = new Set<string>()
  const ruleGroups = new Set<string>()
  let advice = 0
  let negation = 0
  let reports = 0
  for (const window of windows) {
    if (window.advice) advice++
    if (window.negation) negation++
    if (window.reported) reports++
    for (const rule of window.rules) {
      (rule.strongCall ? strongRules : weakRules).add(rule.id)
      ruleGroups.add(rule.category)
    }
    if (!window.model) continue
    const { probability, categories } = window.model
    probs.push(probability)
    if (!window.advice && !window.reported) clean.push(probability)
    if (probability >= .35) for (const category of categories) if (category.probability >= .65) groups.add(category.id)
  }
  const mean = (values: number[]) => values.reduce((sum, p) => sum + p, 0) / Math.max(1, values.length)
  const above = (threshold: number) => probs.filter(p => p >= threshold).length
  const recentMean = mean(probs.slice(-3))
  const peak = probs.sort((a, b) => b - a)
  clean.sort((a, b) => b - a)
  const current = windows[windows.length - 1]
  const values = [peak[0] ?? 0, peak[1] ?? 0, above(.35), above(.6), above(.8), mean(peak),
    strongRules.size, weakRules.size, groups.size, advice, negation, reports, clean[0] ?? 0, clean[1] ?? 0,
    current?.model?.probability ?? 0, recentMean, Number(current?.advice ?? false), Number(current?.negation ?? false),
    Number(current?.reported ?? false), ruleGroups.size, probs.length]
  return { values, canEscalate: Boolean(current?.model && !current.advice && !current.reported && clean.length >= 2) }
}

export function callProbability(values: readonly number[], policy: Pick<CallAggregator, 'weights' | 'bias'>) {
  const logit = policy.weights.reduce((sum, weight, index) => sum + weight * values[index]!, policy.bias)
  return 1 / (1 + Math.exp(-logit))
}
