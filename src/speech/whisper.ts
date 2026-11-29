import { captureUrl, prepareSpeechRuntime, wasmPaths, workerUrl } from './speech-assets'
import type { ModelProgress, SpeechCallbacks, SpeechError, SpeechLanguage, SpeechMetrics, SpeechSource } from './types'
import { audioOverlap, mergePendingAudio } from './whisper-audio'
import { prefersWebGpu } from './whisper-backend'
import { whisperModelFor } from './whisper-model'
import type { CaptureMessage, ModelWeight, WhisperRequest, WhisperResponse } from './whisper-protocol'

export class WhisperSpeechSource implements SpeechSource {
  private worker?: Worker
  private context?: AudioContext
  private stream?: MediaStream
  private microphoneRequested = false
  private input?: MediaStreamAudioSourceNode
  private capture?: AudioWorkletNode
  private callbacks?: SpeechCallbacks
  private download?: AbortController
  private backend?: SpeechMetrics['backend']
  private transcribing = false
  private pending?: Float32Array<ArrayBuffer>
  private overlap?: Float32Array<ArrayBuffer>
  private retrySamples?: Float32Array<ArrayBuffer>

  constructor(private readonly language: SpeechLanguage, private readonly model = whisperModelFor(language),
    private readonly options: { detectMuted?: boolean } = {}) {}

  start(callbacks: SpeechCallbacks) {
    this.stop()
    this.callbacks = callbacks
    try {
      this.context = new AudioContext()
      // Unlock audio while the start button's user gesture is still active.
      void this.context.resume().catch(() => {})
    } catch {
      this.fail('microphone')
      return
    }
    const download = new AbortController()
    this.download = download
    void this.prepare(download.signal, callbacks)
  }

  stop() {
    this.callbacks = undefined
    this.download?.abort()
    this.download = undefined
    const stream = this.stream
    this.stream = undefined
    this.microphoneRequested = false
    stream?.getTracks().forEach(track => track.stop())
    const capture = this.capture
    this.capture = undefined
    capture?.port.postMessage('clear')
    capture?.port.close()
    capture?.disconnect()
    this.input?.disconnect()
    this.input = undefined
    const context = this.context
    this.context = undefined
    if (context) void context.close().catch(() => {})
    this.worker?.terminate()
    this.worker = undefined
    this.backend = undefined
    this.transcribing = false
    this.pending?.fill(0)
    this.pending = undefined
    this.overlap?.fill(0)
    this.overlap = undefined
    this.retrySamples?.fill(0)
    this.retrySamples = undefined
  }

  private fail(error: SpeechError) {
    const callbacks = this.callbacks
    this.stop()
    callbacks?.onError(error)
  }

  private async prepare(signal: AbortSignal, callbacks: SpeechCallbacks) {
    try {
      const { size, modelId } = this.model
      const { runtime, weights } = await prepareSpeechRuntime(size, signal, progress => callbacks.onProgress(progress), modelId)
      signal.throwIfAborted()
      this.loadWorker(prefersWebGpu(), runtime, weights)
    } catch {
      if (!signal.aborted) this.fail('model')
    }
  }

  private loadWorker(preferGpu: boolean, runtime: ModelProgress, weights: ModelWeight[]) {
    this.worker?.terminate()
    this.backend = undefined
    this.transcribing = false
    const worker = new Worker(workerUrl, { type: 'module' })
    this.worker = worker
    const restartOnWasm = (phase: SpeechError) => {
      // ONNX retains failed initialization state. Replay any in-flight audio in a fresh worker.
      try {
        this.loadWorker(false, runtime, weights)
      } catch {
        this.fail(phase)
      }
    }
    worker.onerror = event => {
      event.preventDefault()
      if (this.worker !== worker) return
      const phase = this.backend ? 'transcription' : 'model'
      if (preferGpu && this.backend !== 'wasm') restartOnWasm(phase)
      else this.fail(phase)
    }
    worker.onmessage = (event: MessageEvent<WhisperResponse>) => {
      const callbacks = this.callbacks
      if (!callbacks || this.worker !== worker) return
      const message = event.data
      switch (message.type) {
        case 'progress':
          if (!this.stream) callbacks.onProgress({
            loaded: runtime.loaded + message.progress.loaded,
            total: runtime.total + message.progress.total,
          })
          break
        case 'ready':
          this.backend = message.metrics.backend
          callbacks.onMetrics(message.metrics)
          if (this.worker !== worker) break
          if (!this.microphoneRequested) {
            this.microphoneRequested = true
            void this.openMicrophone(callbacks)
          } else this.sendPending()
          break
        case 'result':
          if (message.retryOnWasm) {
            restartOnWasm('transcription')
            break
          }
          this.retrySamples?.fill(0)
          this.retrySamples = undefined
          this.transcribing = false
          callbacks.onMetrics(message.metrics)
          if (this.worker === worker && message.text) callbacks.onFinal(message.text)
          this.sendPending()
          break
        case 'error':
          if (message.backend === 'webgpu' && preferGpu) restartOnWasm(message.phase)
          else this.fail(message.phase)
          break
      }
    }
    worker.postMessage({
      type: 'load', ...this.model, language: this.language, preferGpu, weights, wasmPaths,
    } satisfies WhisperRequest)
  }

  private async openMicrophone(callbacks: SpeechCallbacks) {
    const context = this.context
    if (!context) return
    try {
      await context.audioWorklet.addModule(captureUrl)
      if (this.context !== context) return
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      })
      if (this.context !== context) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      this.stream = stream
      callbacks.onMicrophone(true)
      if (this.context !== context) return
      for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', () => {
          if (this.stream === stream) this.fail('microphone')
        })
      }
      const input = context.createMediaStreamSource(stream)
      const capture = new AudioWorkletNode(context, 'call-audio', {
        channelCount: 1,
        channelCountMode: 'explicit',
        processorOptions: { longBatches: this.model.size === 'small', ...this.options },
      })
      this.input = input
      this.capture = capture
      capture.onprocessorerror = () => { if (this.capture === capture) this.fail('microphone') }
      capture.port.onmessage = (event: MessageEvent<CaptureMessage>) => {
        const message = event.data
        if (this.capture !== capture) {
          if (message.type === 'audio') message.samples.fill(0)
          return
        }
        if (message.type === 'muted') this.fail('muted')
        else if (message.type === 'activity') callbacks.onActivity()
        else {
          const previous = this.pending ?? this.overlap
          this.pending = previous ? mergePendingAudio(previous, message.samples) : message.samples
          if (previous) {
            previous.fill(0)
            message.samples.fill(0)
          }
          this.overlap = undefined
          this.sendPending()
        }
      }
      input.connect(capture).connect(context.destination)
      callbacks.onReady()
      await context.resume()
    } catch (error) {
      if (this.context !== context) return
      this.fail(error instanceof DOMException && error.name === 'NotAllowedError' ? 'permission' : 'microphone')
    }
  }

  private sendPending() {
    const samples = this.retrySamples ?? this.pending
    if (!samples || !this.backend || !this.worker || this.transcribing) return
    if (this.retrySamples) {
      this.retrySamples = undefined
    } else {
      this.pending = undefined
      this.overlap = audioOverlap(samples)
    }
    const outbound = this.backend === 'webgpu' ? samples.slice() : samples
    if (this.backend === 'webgpu') this.retrySamples = samples
    this.transcribing = true
    try {
      this.worker.postMessage({ type: 'audio', samples: outbound } satisfies WhisperRequest, [outbound.buffer])
    } catch {
      outbound.fill(0)
      this.fail('transcription')
    }
  }
}
