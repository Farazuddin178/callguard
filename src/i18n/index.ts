import type { RuleId } from '../detect/rules'
import type { RiskResult, SemanticCategory } from '../detect/score'
import { speechLanguages, type SpeechLanguage } from '../speech/types'
import en from './en.json'
import hi from './hi.json'

export const explanationLanguages = speechLanguages
export type ExplanationLanguage = SpeechLanguage
export type Copy = typeof en.ui

const translations = { en, hi } satisfies Record<
  ExplanationLanguage,
  { ruleExplanations: Record<RuleId, string>; modelCategoryExplanations: Record<SemanticCategory, string> }
>

export function getRuleExplanation(id: RuleId, language: ExplanationLanguage): string {
  return translations[language].ruleExplanations[id]
}

export function getModelCategoryExplanation(id: SemanticCategory, language: ExplanationLanguage): string {
  return translations[language].modelCategoryExplanations[id]
}

export function getCallWindowExplanation(evidence: NonNullable<RiskResult['callEvidence']>[number], language: ExplanationLanguage): string {
  return [getCopy(language).callWindow.replace('{number}', String(evidence.window)),
    ...evidence.ruleIds.map(id => getRuleExplanation(id, language)),
    ...evidence.tactics.map(id => getModelCategoryExplanation(id, language))].join(' ')
}

export function getCopy(language: ExplanationLanguage): Copy {
  return translations[language].ui
}
