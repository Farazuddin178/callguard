import wasmUrl from '../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url'
import wasmModuleUrl from '../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url'
import captureUrl from './capture.worklet?worker&url'
import workerUrl from './whisper.worker?worker&url'
import { whisperModelId, whisperWeightBase, type ModelWeight, type WasmPaths } from './whisper-protocol'
import type { ModelProgress, ModelSize } from './types'

export { captureUrl, workerUrl }
// Older installs can have the same module cached without the isolation header required by its workers.
const threadedModuleUrl = import.meta.env.DEV ? wasmModuleUrl : `${wasmModuleUrl}?isolation=1`
export const wasmPaths: WasmPaths = { wasm: wasmUrl, mjs: threadedModuleUrl }

const runtimeCache = 'callguard-speech-runtime'
const runtimeFiles = [
  { url: workerUrl, bytes: 880_000 },
  { url: captureUrl, bytes: 2_000 },
  { url: wasmUrl, bytes: 21_596_019 },
  { url: threadedModuleUrl, bytes: 44_484 },
]

const weightSizes: Record<ModelSize, [encoderMB: number, decoderMB: number]> = {
  tiny: [10.1, 30.7],
  base: [23.2, 53.7],
  small: [92.3, 157],
}

export async function missingModelWeights(size: ModelSize, modelId = whisperModelId(size)): Promise<ModelWeight[]> {
  const [encoderMB, decoderMB] = modelId === whisperModelId(size) ? weightSizes[size] : [25.87, 79.18]
  const weights = [
    { file: 'onnx/encoder_model_quantized.onnx', bytes: encoderMB * 1_000_000 },
    { file: 'onnx/decoder_model_merged_quantized.onnx', bytes: decoderMB * 1_000_000 },
  ]
  try {
    const base = whisperWeightBase(modelId)
    const found = await Promise.all(weights.map(({ file }) => caches.match(base + file, { cacheName: 'transformers-cache' })))
    return weights.filter((_, index) => !found[index])
  } catch {
    return weights
  }
}

async function openRuntimeCache() {
  try {
    return await caches.open(runtimeCache)
  } catch {
    return undefined
  }
}

export async function downloadSpeechRuntime(signal: AbortSignal, onProgress: (progress: ModelProgress) => void) {
  const empty = { loaded: 0, total: 0 }
  if (import.meta.env.DEV) return empty

  const cache = await openRuntimeCache()
  const files = await Promise.all(runtimeFiles.map(async ({ url: asset, bytes }) => {
    const url = new URL(asset, location.href)
    if (url.origin !== location.origin) throw new Error('Unexpected speech asset origin')
    const cached = await cache?.match(url.href).catch(() => undefined)
    return { url: url.href, loaded: 0, total: cached ? 0 : bytes }
  }))
  signal.throwIfAborted()

  const missing = files.filter(file => file.total > 0)
  const totals = () => missing.reduce((sum, { loaded, total }) => ({
    loaded: sum.loaded + loaded,
    total: sum.total + total,
  }), empty)
  if (!missing.length) return empty

  let lastReport = -Infinity
  function report() {
    const now = performance.now()
    if (now - lastReport < 100) return
    lastReport = now
    onProgress(totals())
  }
  report()

  await Promise.all(missing.map(async file => {
    const { url } = file
    // Before the service worker claims the first page, seed the same runtime cache.
    const seedCache = navigator.serviceWorker?.controller ? undefined : cache
    const response = await requestStaticAsset(url, signal)
    if (!response.ok || !response.body) throw new Error('Speech asset unavailable')
    const stored = seedCache?.put(url, response.clone()).catch(() => {})
    const length = Number(response.headers.get('content-length'))
    if (length > 0 && !response.headers.get('content-encoding')) file.total = length
    const reader = response.body.getReader()
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        file.loaded += value.byteLength
        file.total = Math.max(file.total, file.loaded)
        report()
      }
      file.total = file.loaded
      await stored
    } finally {
      reader.releaseLock()
    }
  }))
  const progress = totals()
  onProgress(progress)
  return progress
}

async function requestStaticAsset(url: string, signal: AbortSignal) {
  return fetch(url, { signal, credentials: 'omit', mode: 'same-origin', redirect: 'error' })
}

export function requestSampleAsset(asset: 'manifest.json' | `${string}.mp3`, signal: AbortSignal) {
  if (!/^(?:manifest\.json|[a-z0-9-]+\.mp3)$/.test(asset)) throw new Error('Invalid sample asset')
  return requestStaticAsset(`/samples/${asset}`, signal)
}

export async function prepareSpeechRuntime(size: ModelSize, signal: AbortSignal, onProgress: (value: ModelProgress) => void, modelId?: string) {
  const weights = await missingModelWeights(size, modelId)
  const modelBytes = weights.reduce((sum, { bytes }) => sum + bytes, 0)
  signal.throwIfAborted()
  const runtime = await downloadSpeechRuntime(signal, ({ loaded, total }) => {
    if (!signal.aborted) onProgress({ loaded, total: total + modelBytes })
  })
  signal.throwIfAborted()
  if (modelBytes > 0 && runtime.total === 0) onProgress({ loaded: 0, total: modelBytes })
  return { runtime, weights }
}
