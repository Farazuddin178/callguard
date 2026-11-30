import type { WhisperLanguage } from './whisper-protocol'

export function whisperModelSize(language: WhisperLanguage) {
  return language === 'hi' ? 'small' : 'base'
}
