import type { SemanticCategory, SemanticPrediction } from './score'
import { semanticCallText } from './semantic-input.ts'

type LinearHead = { weights: number[]; bias: number }
type CategoryHead = { id: SemanticCategory } & LinearHead

export type SemanticHeads = {
  schemaVersion: 1
  configHash: string
  input: { prefix: string; maxTokens: number; callMaxTokens?: number }
  meanWeight?: number
  scam: LinearHead
  categories: CategoryHead[]
  thresholds: SemanticPrediction['thresholds']
  policy?: SemanticPrediction['policy']
  context?: { segments: 2 | 3; scam: LinearHead; categories?: CategoryHead[];
    veto?: { segments: 2 | 3; scam: LinearHead } }
}

export function validContextHeads(heads: SemanticHeads) {
  const context = heads.context
  if (!context) return true
  const valid = (head: LinearHead) => head.weights?.length === heads.scam.weights.length
    && head.weights.every(Number.isFinite) && Number.isFinite(head.bias)
  const categories = context.categories ?? []
  const veto = context.veto
  const cutoff = heads.policy?.genuineVeto?.confidence
  return (context.segments === 2 || context.segments === 3) && !!context.scam && valid(context.scam)
    && Array.isArray(categories) && categories.every(head => !!head && valid(head) && heads.categories.some(base => base.id === head.id))
    && new Set(categories.map(head => head.id)).size === categories.length
    && (veto ? (veto.segments === 2 || veto.segments === 3) && !!veto.scam && valid(veto.scam)
      && cutoff !== undefined && cutoff >= .5 && cutoff <= 1 : cutoff === undefined)
}

export async function predictSemanticCall(segments: readonly string[], heads: SemanticHeads,
  encode: (text: string) => Promise<ArrayLike<number>>): Promise<SemanticPrediction> {
  const text = semanticCallText(segments, heads.context?.segments ?? 1)
  const embedding = await encode(text)
  const primary = predictSemanticHeads(embedding, heads, true)
  const veto = heads.context?.veto
  if (!veto) return primary
  const vetoText = semanticCallText(segments, veto.segments)
  try {
    return { ...primary, genuineProbability: 1 - probability(vetoText === text ? embedding : await encode(vetoText), veto.scam) }
  } catch {
    // The primary warning remains available if the optional inference fails.
    return primary
  }
}

function probability(embedding: ArrayLike<number>, head: LinearHead) {
  if (embedding.length !== head.weights.length) throw new Error('Unexpected embedding size')
  const logit = head.weights.reduce((sum, weight, index) => sum + weight * embedding[index]!, head.bias)
  return 1 / (1 + Math.exp(-logit))
}

export function predictSemanticHeads(embedding: ArrayLike<number>, heads: SemanticHeads, contextual = false): SemanticPrediction {
  const context = contextual ? heads.context : undefined
  const probabilityFor = (base: CategoryHead) => probability(embedding, context?.categories?.find(head => head.id === base.id) ?? base)
  return {
    probability: probability(embedding, context?.scam ?? heads.scam),
    categories: heads.categories.map(head => ({ id: head.id, probability: probabilityFor(head) })),
    thresholds: heads.thresholds,
    ...(heads.policy && { policy: heads.policy }),
  }
}
