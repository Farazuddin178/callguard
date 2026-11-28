import { expect, it } from 'vitest'
import { audioOverlap, mergePendingAudio } from '../src/speech/whisper-audio'
import { AUDIO_SAMPLE_RATE } from '../src/speech/whisper-protocol'

it('appends waiting chunks in order without writing to the inputs', () => {
  const previous = new Float32Array([1, 2])
  const incoming = new Float32Array([3, 4])
  expect(mergePendingAudio(previous, incoming)).toEqual(new Float32Array([1, 2, 3, 4]))
  expect(previous).toEqual(new Float32Array([1, 2]))
  expect(incoming).toEqual(new Float32Array([3, 4]))
})

it('keeps the newest 24 seconds even if one input exceeds the entire cap', () => {
  const previous = new Float32Array(20 * AUDIO_SAMPLE_RATE).fill(1)
  const incoming = new Float32Array(8 * AUDIO_SAMPLE_RATE).fill(2)
  const batch = mergePendingAudio(previous, incoming)
  expect(batch).toHaveLength(24 * AUDIO_SAMPLE_RATE)
  expect(batch.subarray(0, 16 * AUDIO_SAMPLE_RATE).every(sample => sample === 1)).toBe(true)
  expect(batch.subarray(16 * AUDIO_SAMPLE_RATE).every(sample => sample === 2)).toBe(true)
  const oversized = new Float32Array(25 * AUDIO_SAMPLE_RATE).fill(3, AUDIO_SAMPLE_RATE)
  const latest = mergePendingAudio(previous, oversized)
  expect(latest).toHaveLength(24 * AUDIO_SAMPLE_RATE)
  expect(latest.every(sample => sample === 3)).toBe(true)
})

it('copies the final half second to prefix the next batch', () => {
  const halfSecond = AUDIO_SAMPLE_RATE / 2
  const batch = new Float32Array(AUDIO_SAMPLE_RATE).fill(1).fill(2, halfSecond)
  const overlap = audioOverlap(batch)
  batch.fill(0)
  const next = mergePendingAudio(overlap, new Float32Array(AUDIO_SAMPLE_RATE).fill(3))
  expect(next).toEqual(new Float32Array(3 * halfSecond).fill(2).fill(3, halfSecond))
  expect(audioOverlap(new Float32Array([1, 2]))).toEqual(new Float32Array([1, 2]))
})

