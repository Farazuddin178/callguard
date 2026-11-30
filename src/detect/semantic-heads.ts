import type { SemanticCategory, SemanticPrediction } from './score'

type LinearHead = { weights: number[]; bias: number }

export type SemanticHeads = {
  schemaVersion: 1
  configHash: string
  input: { prefix: string; maxTokens: number; callMaxTokens?: number }
  meanWeight?: number
  scam: LinearHead
  categories: ({ id: SemanticCategory } & LinearHead)[]
  thresholds: SemanticPrediction['thresholds']
  policy?: SemanticPrediction['policy']
  context?: { segments: 2 | 3; scam: LinearHead }
}

function probability(embedding: ArrayLike<number>, head: LinearHead) {
  if (embedding.length !== head.weights.length) throw new Error('Unexpected embedding size')
  const logit = head.weights.reduce((sum, weight, index) => sum + weight * embedding[index]!, head.bias)
  return 1 / (1 + Math.exp(-logit))
}

export function predictSemanticHeads(embedding: ArrayLike<number>, heads: SemanticHeads, contextual = false): SemanticPrediction {
  return {
    probability: probability(embedding, contextual && heads.context ? heads.context.scam : heads.scam),
    categories: heads.categories.map(head => ({ id: head.id, probability: probability(embedding, head) })),
    thresholds: heads.thresholds,
    ...(heads.policy && { policy: heads.policy }),
  }
}
