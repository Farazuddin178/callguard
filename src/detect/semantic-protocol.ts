import type { SemanticBackend } from './semantic-runtime'
import type { SemanticPrediction } from './score'

export type SemanticTiming = { backend: SemanticBackend; inferenceMs: number }

export type SemanticRequest =
  | { type: 'load'; wasmPaths: { wasm: string; mjs: string }; preferGpu: boolean }
  | { type: 'predict'; text: string; preferRecent?: boolean; context?: readonly string[] }

export type SemanticResponse =
  | { type: 'ready' }
  | { type: 'result'; prediction: SemanticPrediction; timing: SemanticTiming }
  | { type: 'error' }
