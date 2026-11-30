import { inspectLiveRules, type RuleHit } from './rules.ts'
import { callPrefix, callProbability, validCallAggregator } from './call-aggregator.ts'
import { agreeingTactics, binaryScore, CAREFUL_THRESHOLD as CAREFUL, SCAM_LIKELY_THRESHOLD as RED,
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

  prefix(at: number) {
    return callPrefix(this.windows.filter(window => window.at <= at && at - window.at <= EVIDENCE_MS))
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
      const prefix = this.prefix(current.at)
      const probability = callProbability(prefix.values, aggregator)
      if (prefix.canEscalate && probability >= aggregator.red) {
        const eligible = this.windows.filter(window => window.at <= current.at && current.at - window.at <= EVIDENCE_MS
          && !window.advice && !window.reported && window.model)
        const evidenceWindows = eligible.sort((a, b) => (b.model?.probability ?? 0) - (a.model?.probability ?? 0)).slice(0, 3)
        return warned(RED, evidenceWindows.reduce<RuleHit[]>((hits, item) => hits.concat(item.rules), []),
          evidenceWindows.map(item => evidence(item, item.rules, item.ranked)))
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
      if (corroborator && hasNeighbourSupport(first.other)) {
        return warned(RED, [first.rule], [evidence(first.other, [first.rule]), evidence(corroborator, [], corroborator.ranked)])
      }
    }
    if (policy && current.model) {
      const cutoff = Math.max(CAREFUL, policy.modelScore)
      const supporting = windows.filter(other => other.model && other.score >= cutoff)
      if (Number.isInteger(policy.count) && policy.count >= 2 && current.score >= cutoff && supporting.length >= policy.count) {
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
