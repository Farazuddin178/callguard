import type { RuleHit } from './rules.ts'
import type { SemanticCategory, SemanticPrediction } from './score.ts'

export const callFeatureNames = [
  'max', 'secondMax', 'above35', 'above60', 'above80', 'mean', 'strongRules', 'weakRules', 'tacticGroups',
  'advice', 'negation', 'reports', 'cleanMax', 'cleanSecond', 'current', 'recentMean', 'currentAdvice',
  'currentNegation', 'currentReport', 'ruleGroups', 'modeledWindows',
] as const
export const calibratedCallFeatureNames = [...callFeatureNames, 'maxAction', 'secondAction', 'currentAction', 'recentAction'] as const
const windowLimit = 6
const actionCategories: ReadonlySet<SemanticCategory> = new Set([
  'credentials', 'impersonation', 'threats', 'isolation', 'remote-access', 'money-transfer', 'advance-fee',
])

type Aggregator = {
  features: readonly string[]
  weights: readonly number[]
  bias: number
  careful: number
  red: number
}
export type CallAggregator = Aggregator & ({ version: 1 } | { version: 2; minAction: number; minSupport: number })

type Observation = {
  rules: readonly RuleHit[]
  model?: SemanticPrediction | null
  advice: boolean
  negation: boolean
  reported: boolean
}

export function validCallAggregator(policy: CallAggregator) {
  const names = policy.version === 1 ? callFeatureNames : calibratedCallFeatureNames
  return (policy.version === 1 || (policy.version === 2 && policy.minAction > 0 && policy.minAction <= 1
    && policy.minSupport > 0 && policy.minSupport <= 1))
    && policy.features?.length === names.length && names.every((name, index) => policy.features[index] === name)
    && policy.weights?.length === names.length && policy.weights.every(Number.isFinite)
    && Number.isFinite(policy.bias) && policy.careful >= 0 && policy.careful < policy.red && policy.red <= 1
}

export function isCallAction(category: SemanticCategory) {
  return actionCategories.has(category)
}

export function isCallIntentRule(rule: RuleHit) {
  return rule.category !== 'urgency' && rule.id !== 'service-shutoff'
    && rule.id !== 'link-request' && rule.id !== 'callback-request'
}

export function callPrefix(windows: readonly Observation[], version: CallAggregator['version'] = 1) {
  const probs: number[] = []
  const clean: number[] = []
  const actions: number[] = []
  const strongRules = new Set<string>()
  const weakRules = new Set<string>()
  const groups = new Set<string>()
  const ruleGroups = new Set<string>()
  let advice = 0
  let negation = 0
  let reports = 0
  let actionRule = false
  let currentAction = 0
  for (const window of windows) {
    currentAction = 0
    if (window.advice) advice++
    if (window.negation) negation++
    if (window.reported) reports++
    for (const rule of window.rules) {
      (rule.strongCall ? strongRules : weakRules).add(rule.id)
      ruleGroups.add(rule.category)
    }
    if (version === 2 && !window.advice && !window.reported) actionRule ||= window.rules.some(isCallIntentRule)
    if (!window.model) continue
    const { probability, categories } = window.model
    probs.push(probability)
    if (!window.advice && !window.reported) {
      clean.push(probability)
      if (version === 2) {
        currentAction = Math.max(0, ...categories.filter(head => isCallAction(head.id)).map(head => head.probability))
        actions.push(currentAction)
      }
    }
    if (probability >= .35) for (const category of categories) {
      if (category.probability >= .65 && (version === 1 || isCallAction(category.id))) groups.add(category.id)
    }
  }
  const mean = (values: number[]) => values.reduce((sum, p) => sum + p, 0) / Math.max(1, values.length)
  const limit = (count: number) => version === 2 ? Math.min(windowLimit, count) : count
  const above = (threshold: number) => limit(probs.filter(p => p >= threshold).length)
  const recentMean = mean(probs.slice(-3))
  const peak = probs.sort((a, b) => b - a)
  clean.sort((a, b) => b - a)
  const current = windows[windows.length - 1]
  const values = [peak[0] ?? 0, peak[1] ?? 0, above(.35), above(.6), above(.8), mean(peak),
    strongRules.size, weakRules.size, groups.size, advice, negation, reports, clean[0] ?? 0, clean[1] ?? 0,
    current?.model?.probability ?? 0, recentMean, Number(current?.advice ?? false), Number(current?.negation ?? false),
    Number(current?.reported ?? false), ruleGroups.size, limit(probs.length)]
  const recentAction = mean(actions.slice(-3))
  const [maxAction = 0, secondAction = 0] = actions.sort((a, b) => b - a)
  if (version === 2) values.push(maxAction, secondAction, currentAction, recentAction)
  return { values, canEscalate: Boolean(current?.model && !current.advice && !current.reported && clean.length >= 2),
    maxAction, cleanSecond: clean[1] ?? 0, actionRule }
}

export function callProbability(values: readonly number[], policy: Pick<CallAggregator, 'weights' | 'bias'>) {
  const logit = policy.weights.reduce((sum, weight, index) => sum + weight * values[index]!, policy.bias)
  return 1 / (1 + Math.exp(-logit))
}
