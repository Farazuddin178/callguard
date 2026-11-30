import { predictScamProbability } from './model.ts'
import { scoreTranscript, type SemanticPrediction } from './score.ts'

export function scoreClip(text: string, prediction?: SemanticPrediction) {
  return scoreTranscript(text, prediction ?? predictScamProbability(text), true)
}
