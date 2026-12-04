import { detectFallbackCallRules, inspectLiveRules, type RuleHit } from './rules.ts'
import { callPrefix, callProbability, isCallAction, isCallIntentRule, validCallAggregator, type CallAggregator } from './call-aggregator.ts'
import { agreeingTactics, binaryScore, scoreTranscript, CAREFUL_THRESHOLD as CAREFUL, SCAM_LIKELY_THRESHOLD as RED,
  type LiveCallPolicy, type RiskResult, type SemanticCategory, type SemanticPrediction } from './score.ts'

const EVIDENCE_MS = 60_000

export type CallWindow = {
  key: string
  rules: RuleHit[]
  model?: SemanticPrediction | null
  score: number
  ranked: SemanticCategory[]
  advice: boolean
  negation: boolean
  reported: boolean
}
type Numbered = CallWindow & { at: number; number: number }

export function inspectCallWindow(text: string, model?: SemanticPrediction | null, fallback = 0, previous = ''): CallWindow {
  return {
    key: text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim(),
    ...inspectLiveRules(text, previous), model,
    score: model ? binaryScore(model) : Math.round(fallback * 20),
    ranked: model ? [...model.categories].sort((a, b) => b.probability - a.probability)
      .filter((item, index) => index === 0 || item.probability >= .5).slice(0, 3).map(item => item.id) : [],
  }
}

export function scoreLiveFallback(text: string, probability: number): RiskResult {
  const risk = scoreTranscript(text, probability, false, detectFallbackCallRules(text), true)
  return risk.level === 'scam-likely' && !risk.rules.some(isCallIntentRule)
    ? { ...risk, level: 'careful', score: RED - 1 }
    : risk
}

function evidence(from: Numbered, rules: RuleHit[] = [], tactics: SemanticCategory[] = []) {
  return { window: from.number, ruleIds: rules.map(rule => rule.id), tactics }
}

function warned(points: number, rules: RuleHit[], trace: NonNullable<RiskResult['callEvidence']>): RiskResult {
  const tactics = [...new Set(trace.reduce<SemanticCategory[]>((ids, item) => ids.concat(item.tactics), []))]
  return { score: points, level: 'scam-likely', rules: [...new Map(rules.map(rule => [rule.id, rule])).values()],
    callEvidence: trace.sort((a, b) => a.window - b.window),
    ...(tactics.length > 0 && { modelCategories: tactics, modelEscalated: true }) }
}

export class LiveCallDecision {
  private windows: Numbered[] = []
  private sequence = 0
  private latest = -Infinity

  reset() {
    this.windows = []
    this.sequence = 0
    this.latest = -Infinity
  }

  score(window: CallWindow, at: number, finalized: boolean, policy?: LiveCallPolicy): RiskResult {
    const numbered = { ...window, at, number: this.sequence + 1 }
    const strong = window.rules.filter(rule => rule.strongCall)
    if (finalized && window.key && Number.isFinite(at)) {
      this.latest = Math.max(this.latest, at)
      this.windows = this.windows.filter(other => this.latest - other.at <= EVIDENCE_MS)
      const previous = this.windows.find(other => other.at === at)
      if (previous?.key === window.key) {
        numbered.number = previous.number
        if (previous.model && !window.model) return this.decide(previous, strong, policy)
        Object.assign(previous, numbered)
      } else if (!previous && at === this.latest && !this.windows.some(other => other.key === window.key)) {
        numbered.number = ++this.sequence
        this.windows.push(numbered)
      } else {
        return this.preview(numbered, strong)
      }
      return this.decide(numbered, strong, policy)
    }
    return this.preview(numbered, strong)
  }

  prefix(at: number, version: CallAggregator['version'] = 1) {
    return callPrefix(this.windows.filter(window => window.at <= at && at - window.at <= EVIDENCE_MS), version)
  }

  genuineConfidence(at: number) {
    const recent = this.windows.filter(window => window.at <= at && at - window.at <= 15_000
      && !window.advice && !window.reported).slice(-3)
    if (recent.length < 2 || recent[recent.length - 1]?.at !== at) return undefined
    const probabilities = recent.map(window => window.model?.genuineProbability ?? -1)
    if (probabilities.some(value => !Number.isFinite(value) || value < 0 || value > 1)) return undefined
    return Math.min(probabilities[probabilities.length - 1]!,
      probabilities.reduce((sum, value) => sum + value, 0) / probabilities.length)
  }

  private preview(current: Numbered, strong: RuleHit[]): RiskResult {
    if (strong.length) return warned(Math.max(RED, ...strong.map(rule => rule.weight)), strong, [evidence(current, strong)])
    const score = Math.min(RED - 1, Math.max(current.score, current.rules.length ? CAREFUL : 0,
      ...current.rules.map(rule => rule.weight)))
    return { score, level: score >= CAREFUL ? 'careful' : 'safe', rules: current.rules,
      ...(!current.rules.length && score >= CAREFUL && { modelCategories: current.ranked }) }
  }

  private decide(current: Numbered, strong: RuleHit[], policy?: LiveCallPolicy): RiskResult {
    if (strong.length || current.model === null) return this.preview(current, strong)
    const aggregator = current.model?.policy?.aggregator
    if (aggregator && validCallAggregator(aggregator)) {
      const prefix = this.prefix(current.at, aggregator.version)
      const probability = callProbability(prefix.values, aggregator)
      const evidenceAgrees = aggregator.version === 1 || prefix.actionRule
        || (prefix.maxAction >= aggregator.minAction && prefix.cleanSecond >= aggregator.minSupport)
      if (prefix.canEscalate && evidenceAgrees && probability >= aggregator.red) {
        const eligible = this.windows.filter(window => window.at <= current.at && current.at - window.at <= EVIDENCE_MS
          && !window.advice && !window.reported && (window.model || aggregator.version === 2 && window.rules.some(isCallIntentRule)))
        const strength = (window: Numbered) => {
          if (aggregator.version === 1) return window.model?.probability ?? 0
          const action = Math.max(0, ...(window.model?.categories.filter(head => isCallAction(head.id))
            .map(head => head.probability) ?? []))
          return window.rules.some(isCallIntentRule) ? 2 : action >= aggregator.minAction ? 1 + action : window.model?.probability ?? 0
        }
        const sources = eligible.sort((a, b) => strength(b) - strength(a)).slice(0, 3)
        const supportingRules = (item: Numbered) => aggregator.version === 1 ? item.rules : item.rules.filter(isCallIntentRule)
        const tactics = (item: Numbered) => aggregator.version === 1 ? item.ranked
          : item.model?.categories.filter(head => isCallAction(head.id) && head.probability >= aggregator.minAction)
            .sort((a, b) => b.probability - a.probability).slice(0, 3).map(head => head.id) ?? []
        const rules = sources.reduce<RuleHit[]>((hits, item) => hits.concat(supportingRules(item)), [])
        const veto = current.model?.policy?.genuineVeto
        if (!rules.length && veto && veto.confidence >= .5 && veto.confidence <= 1
          && (this.genuineConfidence(current.at) ?? 0) >= veto.confidence) {
          return { ...this.preview(current, strong), level: 'careful', score: RED - 1 }
        }
        return warned(RED, rules, sources.map(item => evidence(item, supportingRules(item), tactics(item))))
      }
      const preview = this.preview(current, strong)
      if (probability < aggregator.careful) return preview.rules.length ? preview : { score: 0, level: 'safe', rules: [] }
      return { ...preview, level: 'careful', score: Math.max(CAREFUL, preview.score),
        ...(!preview.rules.length && { modelCategories: current.ranked }) }
    }
    const weakScore = Math.max(CAREFUL, policy?.weakScore ?? CAREFUL)
    const windows = this.windows.filter(other => Math.abs(current.at - other.at) <= EVIDENCE_MS)
    const weak: { other: Numbered; rule: RuleHit }[] = []
    for (const other of windows) for (const rule of other.rules) if (!rule.strongCall) weak.push({ other, rule })
    const hasNeighbourSupport = (window: Numbered) => windows.some(other =>
      Math.abs(other.number - window.number) <= 1 && other.model && other.score >= CAREFUL)
    for (const first of weak) {
      const second = weak.find(second => second.rule.category !== first.rule.category
        && (isCallIntentRule(first.rule) || isCallIntentRule(second.rule))
        && (second.other.at === current.at || first.other.at === current.at)
        && (!policy?.splitRules || second.other.at !== first.other.at)
        && (first.other.model === undefined && second.other.model === undefined
          || (Boolean(first.other.model) && first.other.score >= weakScore)
          || (Boolean(second.other.model) && second.other.score >= weakScore)))
      if (second) {
        const modelEvidence = (item: typeof first) => item.other.model && item.other.score >= weakScore ? item.other.ranked : []
        const trace = first.other.at === second.other.at
          ? [evidence(first.other, [first.rule, second.rule], modelEvidence(first))]
          : [evidence(first.other, [first.rule], modelEvidence(first)), evidence(second.other, [second.rule], modelEvidence(second))]
        return warned(RED, [first.rule, second.rule], trace)
      }
      const corroborator = windows.find(other => other.at !== first.other.at && other.model && other.score >= weakScore
        && (other.at === current.at || first.other.at === current.at)
        && (!policy?.weakMatch || other.ranked.includes(first.rule.category)))
      if (isCallIntentRule(first.rule) && corroborator && hasNeighbourSupport(first.other)) {
        return warned(RED, [first.rule], [evidence(first.other, [first.rule]), evidence(corroborator, [], corroborator.ranked)])
      }
    }
    if (policy && current.model) {
      const cutoff = Math.max(CAREFUL, policy.modelScore)
      const supporting = windows.filter(other => other.model && other.score >= cutoff
        && other.model.categories.some(head => isCallAction(head.id) && head.probability >= .65))
      if (Number.isInteger(policy.count) && policy.count >= 2 && supporting.some(window => window.number === current.number)
        && supporting.length >= policy.count) {
        return warned(RED, [], supporting.slice(-policy.count).map(item => evidence(item, [], item.ranked)))
      }
      const red = windows.filter(other => other.model && other.score >= RED)
      for (const signal of red) {
        const corroborator = windows.find(other => other.at !== signal.at && other.model
          && (signal.at === current.at || other.at === current.at) && agreeingTactics(other.model, policy.tacticThreshold).length > 0)
        if (corroborator?.model) return warned(RED, [], [evidence(signal, [], signal.ranked),
          evidence(corroborator, [], agreeingTactics(corroborator.model, policy.tacticThreshold))])
      }
    }
    return this.preview(current, strong)
  }
}
