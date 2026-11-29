import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { transcribeClip } from '../src/speech/clip-whisper'
import { shouldRetryOnWasm } from '../src/speech/whisper-backend'
import type { SpeechMetrics } from '../src/speech/types'
import { AUDIO_SAMPLE_RATE, type CaptureMessage, type WhisperRequest, type WhisperResponse } from '../src/speech/whisper-protocol'
import { WhisperSpeechSource } from '../src/speech/whisper'

vi.mock('../src/speech/speech-assets', () => ({
  captureUrl: '/capture',
  workerUrl: '/worker',
  wasmPaths: { wasm: '/wasm', mjs: '/module' },
  prepareSpeechRuntime: async () => ({ runtime: { loaded: 0, total: 0 }, weights: [] }),
}))

const workers: TestWorker[] = []
const gpu = { backend: 'webgpu', loadMs: 1, audioSeconds: 4, transcriptionMs: 100 } satisfies SpeechMetrics
const wasm = { ...gpu, backend: 'wasm' } satisfies SpeechMetrics

class TestWorker extends EventTarget {
  onmessage?: (event: MessageEvent<WhisperResponse>) => void
  readonly requests: WhisperRequest[] = []
  readonly terminate = vi.fn()

  constructor() {
    super()
    workers.push(this)
  }

  postMessage(request: WhisperRequest, transfer: ArrayBuffer[] = []) {
    this.requests.push(structuredClone(request, { transfer }))
  }

  reply(data: WhisperResponse) {
    this.onmessage?.(new MessageEvent('message', { data }))
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}

beforeEach(() => {
  workers.length = 0
  vi.stubGlobal('Worker', TestWorker)
  vi.stubGlobal('navigator', { gpu: {}, userAgentData: { mobile: false } })
})

afterEach(() => vi.unstubAllGlobals())

async function workerAt(index: number) {
  await vi.waitFor(() => expect(workers[index]?.requests[0]?.type).toBe('load'))
  return workers[index]!
}

const result = (text: string, metrics: SpeechMetrics): WhisperResponse => ({
  type: 'result', language: 'en', text, retryOnWasm: shouldRetryOnWasm(text, 'en', metrics), metrics,
})

it('replays live audio on WASM before merged waiting audio, with overlap and the microphone still on', async () => {
  const port = { onmessage: undefined as ((event: MessageEvent<CaptureMessage>) => void) | undefined, close: vi.fn(), postMessage: vi.fn() }
  const capture = { port, connect: vi.fn(), disconnect: vi.fn() }
  const input = { connect: () => capture, disconnect: vi.fn() }
  const context = {
    audioWorklet: { addModule: vi.fn() }, resume: async () => {}, close: async () => {}, createMediaStreamSource: () => input,
  }
  const stopTrack = vi.fn()
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }], getAudioTracks: () => [] }))
  Object.assign(navigator, { mediaDevices: { getUserMedia } })
  vi.stubGlobal('AudioContext', class { constructor() { return context } })
  vi.stubGlobal('AudioWorkletNode', class { constructor() { return capture } })
  const onReady = vi.fn()
  const onFinal = vi.fn()
  const onError = vi.fn()
  const onMetrics = vi.fn()
  const source = new WhisperSpeechSource('en', undefined, { detectMuted: true })
  const feed = (value: number) => {
    const samples = new Float32Array(AUDIO_SAMPLE_RATE).fill(value)
    port.onmessage?.(new MessageEvent<CaptureMessage>('message', { data: { type: 'audio', samples } }))
    return samples
  }
  source.start({ onReady, onFinal, onMetrics, onError, onPartial: vi.fn(), onActivity: vi.fn(), onMicrophone: vi.fn(), onProgress: vi.fn() })
  try {
    const first = await workerAt(0)
    expect(first.requests[0]).toMatchObject({ preferGpu: true, size: 'base' })
    first.reply({ type: 'ready', metrics: gpu })
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce())
    const inFlight = feed(1)
    expect(first.requests[1]).toMatchObject({ type: 'audio', samples: new Float32Array(AUDIO_SAMPLE_RATE).fill(1) })
    expect(feed(2).every(sample => sample === 0)).toBe(true)
    first.reply(result('Invalid العربية', gpu))
    expect(first.terminate).toHaveBeenCalledOnce()
    expect(feed(3).every(sample => sample === 0)).toBe(true)
    const fallback = await workerAt(1)
    expect(fallback.requests[0]).toMatchObject({ preferGpu: false })
    fallback.reply({ type: 'ready', metrics: wasm })
    expect(fallback.requests[1]).toEqual(first.requests[1])
    expect(inFlight.byteLength).toBe(0)
    fallback.reply(result('You are under', wasm))
    const halfSecond = AUDIO_SAMPLE_RATE / 2
    const batch = new Float32Array(5 * halfSecond).fill(1).fill(2, halfSecond).fill(3, 3 * halfSecond)
    expect(fallback.requests[2]).toMatchObject({ type: 'audio', samples: batch })
    fallback.reply(result('', wasm))
    expect(getUserMedia).toHaveBeenCalledOnce()
    expect(onFinal.mock.calls).toEqual([['You are under']])
    expect(onMetrics).toHaveBeenLastCalledWith(wasm)
    expect(onError).not.toHaveBeenCalled()
    port.onmessage?.(new MessageEvent<CaptureMessage>('message', { data: { type: 'muted' } }))
    expect(onError).toHaveBeenCalledWith('muted')
    expect(stopTrack).toHaveBeenCalledOnce()
  } finally {
    source.stop()
  }
})

it.each(['hi', 'te'] as const)('uses the Small model and longer worklet batches for live %s', async language => {
  const context = {
    audioWorklet: { addModule: vi.fn() }, resume: async () => {}, close: async () => {},
    createMediaStreamSource: () => ({ connect: () => capture, disconnect: vi.fn() }),
  }
  const capture = { port: { close: vi.fn(), postMessage: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() }
  const workletOptions = vi.fn()
  vi.stubGlobal('AudioContext', class { constructor() { return context } })
  vi.stubGlobal('AudioWorkletNode', class {
    constructor(_context: unknown, _name: string, options: AudioWorkletNodeOptions) {
      workletOptions(options)
      return capture
    }
  })
  Object.assign(navigator, { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [], getAudioTracks: () => [] }) } })
  const onReady = vi.fn()
  const source = new WhisperSpeechSource(language)
  source.start({ onReady, onError: vi.fn(), onFinal: vi.fn(), onMetrics: vi.fn(), onPartial: vi.fn(), onActivity: vi.fn(), onMicrophone: vi.fn(), onProgress: vi.fn() })
  try {
    const worker = await workerAt(0)
    expect(worker.requests[0]).toMatchObject({ size: 'small', language })
    worker.reply({ type: 'ready', metrics: wasm })
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce())
    expect(workletOptions).toHaveBeenCalledWith(expect.objectContaining({ processorOptions: { longBatches: true } }))
  } finally {
    source.stop()
  }
})

it('retries a slow clip chunk on WASM and clears its input when complete', async () => {
  const samples = new Float32Array([0.25, 0.5])
  const words = vi.fn()
  const ready = vi.fn()
  const completed = transcribeClip(samples, 'auto', 'base', new AbortController().signal, { words, ready, progress: vi.fn() })
  const first = await workerAt(0)
  first.reply({ type: 'ready', metrics: gpu })
  await vi.waitFor(() => expect(first.requests[1]?.type).toBe('audio'))
  first.reply(result('Bad GPU output', { ...gpu, transcriptionMs: 29_808 }))
  const fallback = await workerAt(1)
  expect(fallback.requests[0]).toMatchObject({ preferGpu: false, language: 'auto' })
  fallback.reply({ type: 'ready', metrics: wasm })
  await vi.waitFor(() => expect(fallback.requests[1]).toEqual(first.requests[1]))
  fallback.reply(result('Correct output', wasm))
  await completed
  expect(words.mock.calls).toEqual([['Correct output']])
  expect(ready).toHaveBeenCalledOnce()
  expect(samples).toEqual(new Float32Array(2))
})
