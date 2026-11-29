import { CaptureBatch, FRAME_SAMPLES } from './capture-batch'
import { SilentMic } from './silent-mic'
import { AUDIO_SAMPLE_RATE, VOICE_RMS_THRESHOLD, type CaptureMessage } from './whisper-protocol'

declare const sampleRate: number
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void

class CallAudio extends AudioWorkletProcessor {
  private readonly batch: CaptureBatch
  private readonly samples: Float32Array<ArrayBuffer>
  private readonly silentMic?: SilentMic
  private offset = 0
  private phase = 0
  private sum = 0
  private count = 0
  private energy = 0
  private frameSamples = 0
  private stopped = false

  constructor(options?: AudioWorkletNodeOptions) {
    super()
    this.batch = new CaptureBatch(options?.processorOptions?.longBatches === true)
    if (options?.processorOptions?.detectMuted === true) this.silentMic = new SilentMic(Math.ceil(sampleRate * 3))
    this.samples = new Float32Array(this.batch.maxSamples)
    this.port.onmessage = () => {
      this.samples.fill(0)
      this.stopped = true
      this.port.close()
    }
  }

  process(inputs: Float32Array[][]) {
    if (this.stopped) return false
    const input = inputs[0]?.[0]
    if (!input) return true
    if (this.silentMic?.push(input)) {
      this.samples.fill(0)
      this.port.postMessage({ type: 'muted' } satisfies CaptureMessage)
      return false
    }
    for (const sample of input) {
      this.sum += sample
      this.count++
      this.phase += AUDIO_SAMPLE_RATE
      if (this.phase < sampleRate) continue
      this.phase -= sampleRate
      this.push(this.sum / this.count)
      this.sum = 0
      this.count = 0
    }
    return true
  }

  private push(sample: number) {
    this.samples[this.offset++] = sample
    this.energy += sample * sample
    this.frameSamples++
    if (this.frameSamples !== FRAME_SAMPLES) return

    const { activity, action } = this.batch.pushFrame(this.energy >= FRAME_SAMPLES * VOICE_RMS_THRESHOLD ** 2)
    this.frameSamples = 0
    this.energy = 0
    if (activity) this.port.postMessage({ type: 'activity' } satisfies CaptureMessage)
    if (!action) return
    if (action === 'send') {
      const samples = this.samples.slice(0, this.offset)
      this.port.postMessage(
        { type: 'audio', samples } satisfies CaptureMessage,
        [samples.buffer],
      )
    }
    this.samples.fill(0, 0, this.offset)
    this.offset = 0
  }
}

registerProcessor('call-audio', CallAudio)
