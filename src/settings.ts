import { speechLanguages, type ModelSize, type SpeechLanguage } from './speech/types'

export type Settings = {
  language: SpeechLanguage
  modelSize: ModelSize
  familyAlert: boolean
  familyNumber: string
}

const key = 'callguard.settings'
const defaults: Settings = { language: 'en', modelSize: 'base', familyAlert: false, familyNumber: '' }

export function isLanguage(value: unknown): value is SpeechLanguage {
  return speechLanguages.some(language => language === value)
}

export function isModelSize(value: unknown): value is ModelSize {
  return value === 'tiny' || value === 'base' || value === 'small'
}

export function normalizeFamilyNumber(value: string) {
  return value.replace(/[^0-9+]/g, '').replace(/(?!^)\+/g, '').slice(0, 16)
}

export function loadSettings(): Settings {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    if (!value || typeof value !== 'object') return defaults
    const storedLanguage = 'language' in value ? value.language : undefined
    const settings: Settings = {
      language: isLanguage(storedLanguage) ? storedLanguage : defaults.language,
      modelSize: 'modelSize' in value && isModelSize(value.modelSize) ? value.modelSize : defaults.modelSize,
      familyAlert: 'familyAlert' in value && value.familyAlert === true,
      familyNumber: 'familyNumber' in value && typeof value.familyNumber === 'string'
        ? normalizeFamilyNumber(value.familyNumber)
        : defaults.familyNumber,
    }
    if (storedLanguage !== undefined && storedLanguage !== settings.language) saveSettings(settings)
    return settings
  } catch {
    return defaults
  }
}

export function saveSettings({ language, modelSize, familyAlert, familyNumber }: Settings) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ language, modelSize, familyAlert, familyNumber }))
  } catch {
    // Private browsing can block preferences. The current selection still works.
  }
}
