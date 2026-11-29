import { predictScamProbability } from './model'
import { scoreTranscript } from './score'
import { getRuleExplanation, type ExplanationLanguage } from '../i18n'

export function score(text: string, lang: ExplanationLanguage) {
  const result = scoreTranscript(text, predictScamProbability(text))
  return {
    score: result.score,
    level: result.level,
    rules: result.rules.map(({ id }) => ({ id, explanation: getRuleExplanation(id, lang) })),
  }
}
