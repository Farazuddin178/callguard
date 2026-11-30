import { CAREFUL_THRESHOLD, SCAM_LIKELY_THRESHOLD, semanticScore, type RiskResult, type SemanticCategory, type SemanticPrediction } from './score.ts'

const EVIDENCE_MS = 60_000

type WindowEvidence = { text: string; at: number; score: number; categories: SemanticCategory[] }

export class CallAccumulation {
  private windows: WindowEvidence[] = []
  private lastAt = -Infinity

  reset() {
    this.windows = []
    this.lastAt = -Infinity
  }

  observe(window: string, at: number, prediction: SemanticPrediction, risk: RiskResult): RiskResult {
    const policy = prediction.policy?.accumulation
    if (!policy || !Number.isInteger(policy.count) || !Number.isInteger(policy.recent)
      || policy.count < 2 || policy.recent < policy.count || policy.recent > 8
      || !(policy.minScore >= CAREFUL_THRESHOLD && policy.minScore < SCAM_LIKELY_THRESHOLD)
      || !Number.isFinite(at) || at <= this.lastAt) return risk
    this.lastAt = at
    this.windows = this.windows.filter(previous => at - previous.at <= EVIDENCE_MS)
    const text = window.normalize('NFKC').toLowerCase().replace(/[\s.,!?;:।]+/gu, ' ').trim()
    if (!text || this.windows.some(previous => previous.text === text)) return risk
    const score = semanticScore(prediction)
    const categories = [...prediction.categories].filter(category => Number.isFinite(category.probability))
      .sort((a, b) => b.probability - a.probability).slice(0, 2).map(category => category.id)
    this.windows = [...this.windows, { text, at, score, categories }].slice(-policy.recent)
    if (risk.level === 'scam-likely' || score < policy.minScore) return risk
    const supporting = this.windows.filter(previous => previous.score >= policy.minScore)
    if (supporting.length < policy.count) return risk
    const categoriesByStrength = new Set<SemanticCategory>()
    for (const previous of supporting.sort((a, b) => b.score - a.score)) {
      for (const id of previous.categories) categoriesByStrength.add(id)
    }
    const reasons = [...categoriesByStrength].slice(0, 3)
    return { ...risk, score: SCAM_LIKELY_THRESHOLD, level: 'scam-likely', modelCategories: reasons, modelEscalated: true }
  }
}
