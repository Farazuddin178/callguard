import { AUDIO_SAMPLE_RATE, MAX_BATCH_SECONDS } from './whisper-protocol.ts'

const MAX_PENDING_SAMPLES = MAX_BATCH_SECONDS * AUDIO_SAMPLE_RATE
const OVERLAP_SAMPLES = AUDIO_SAMPLE_RATE / 2

export function mergePendingAudio(previous: Float32Array, incoming: Float32Array) {
  const latest = incoming.subarray(Math.max(0, incoming.length - MAX_PENDING_SAMPLES))
  const earlier = previous.subarray(Math.max(0, previous.length + latest.length - MAX_PENDING_SAMPLES))
  const batch = new Float32Array(earlier.length + latest.length)
  batch.set(earlier)
  batch.set(latest, earlier.length)
  return batch
}

export function audioOverlap(batch: Float32Array) {
  return batch.slice(Math.max(0, batch.length - OVERLAP_SAMPLES))
}
