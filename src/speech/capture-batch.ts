import { AUDIO_CHUNK_SECONDS, AUDIO_SAMPLE_RATE, MAX_BATCH_SECONDS } from './whisper-protocol.ts'

const FRAMES_PER_SECOND = 25
export const FRAME_SAMPLES = AUDIO_SAMPLE_RATE / FRAMES_PER_SECOND

export class CaptureBatch {
  readonly maxSamples: number
  private frames = 0
  private voiced = 0
  private voiceStreak = 0
  private silence = 0
  private hasSpeech = false

  constructor(private readonly longBatches: boolean) {
    this.maxSamples = AUDIO_SAMPLE_RATE * (longBatches ? MAX_BATCH_SECONDS : AUDIO_CHUNK_SECONDS)
  }

  pushFrame(voiced: boolean) {
    this.frames++
    if (voiced) {
      this.voiced++
      this.voiceStreak++
      this.silence = 0
      if (this.voiceStreak >= 3) this.hasSpeech = true
    } else {
      this.voiceStreak = 0
      this.silence++
    }
    const activity = this.voiceStreak === 3 || (voiced && this.voiceStreak % FRAMES_PER_SECOND === 0)

    // Longer batches start with the first voiced frame. Isolated spikes and leading silence are cleared.
    const idle = this.longBatches && !voiced && !this.hasSpeech
    const flush = this.longBatches && (this.voiced >= 8 * FRAMES_PER_SECOND || this.silence >= 2 * FRAMES_PER_SECOND)
    if (!idle && !flush && this.frames * FRAME_SAMPLES < this.maxSamples) return { activity, action: undefined }

    const action = this.hasSpeech ? 'send' : 'discard'
    this.frames = 0
    this.voiced = 0
    this.silence = 0
    this.hasSpeech = false
    return { activity, action }
  }
}
