import type { ModelSize } from './types'
import { configuredTeluguModel, type WhisperLanguage } from './whisper-protocol'

const configuredModel = configuredTeluguModel(import.meta.env.VITE_TELUGU_WHISPER_MODEL_ID)

export function usesLargerModel(language: WhisperLanguage) {
  return language === 'hi' || language === 'te'
}

export function whisperModelFor(language: WhisperLanguage, teluguModel = configuredModel): { size: ModelSize; modelId?: string } {
  return {
    size: usesLargerModel(language) ? 'small' : 'base',
    modelId: language === 'te' ? teluguModel : undefined,
  }
}
