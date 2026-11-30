import type { ModelProgress, ModelSize, SpeechLanguage, SpeechMetrics } from './types'

export const AUDIO_SAMPLE_RATE = 16_000
export const AUDIO_CHUNK_SECONDS = 4
export const MAX_BATCH_SECONDS = 24
export const VOICE_RMS_THRESHOLD = 0.008
export const WHISPER_MODEL_HOST = 'https://huggingface.co/'
export const whisperModelId = (size: ModelSize) => `onnx-community/whisper-${size}`

export type ModelWeight = { file: string; bytes: number }
export type WasmPaths = { wasm: string; mjs: string }

export type CaptureMessage =
  | { type: 'activity' }
  | { type: 'muted' }
  | { type: 'audio'; samples: Float32Array<ArrayBuffer> }

export type WhisperLanguage = SpeechLanguage | 'auto'

export type WhisperRequest =
  | {
      type: 'load'
      size: ModelSize
      language: WhisperLanguage
      preferGpu: boolean
      weights: ModelWeight[]
      wasmPaths: WasmPaths
    }
  | { type: 'audio'; samples: Float32Array<ArrayBuffer> }

export type WhisperResponse =
  | { type: 'progress'; progress: ModelProgress }
  | { type: 'ready'; metrics: SpeechMetrics }
  | { type: 'result'; text: string; language: SpeechLanguage; retryOnWasm: boolean; metrics: SpeechMetrics }
  | { type: 'error'; phase: 'model' | 'transcription'; backend: SpeechMetrics['backend'] }

export function whisperOptions(language: SpeechLanguage, samples: number) {
  return { language, task: 'transcribe' as const, max_new_tokens: Math.max(64, Math.ceil(samples / AUDIO_SAMPLE_RATE * 13)) }
}
