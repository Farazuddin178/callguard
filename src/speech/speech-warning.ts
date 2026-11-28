import { speakLocally } from './local-voices'
import type { SpeechLanguage } from './types'

export function speakWarning(text: string, language: SpeechLanguage) {
  return speakLocally([text], language, { rate: 0.9 })
}
