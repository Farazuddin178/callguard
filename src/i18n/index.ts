import type { RuleId } from '../detect/rules'
import { speechLanguages, type SpeechLanguage } from '../speech/types'
import en from './en.json'
import hi from './hi.json'

export const explanationLanguages = speechLanguages
export type ExplanationLanguage = SpeechLanguage
export type Copy = typeof en.ui

const translations = { en, hi } satisfies Record<
  ExplanationLanguage,
  { ruleExplanations: Record<RuleId, string> }
>

export function getRuleExplanation(id: RuleId, language: ExplanationLanguage): string {
  return translations[language].ruleExplanations[id]
}

export function getCopy(language: ExplanationLanguage): Copy {
  return translations[language].ui
}
