import { expect, it, vi } from 'vitest'
import { CaptureBatch } from '../src/speech/capture-batch'
import { AUDIO_SAMPLE_RATE } from '../src/speech/whisper-protocol'

const feed = (batch: CaptureBatch, frames: number, voiced: boolean) =>
  Array.from({ length: frames }, () => batch.pushFrame(voiced))

it('sends a four-second Base batch only after sustained voice', () => {
  const batch = new CaptureBatch(false)
  expect(feed(batch, 100, false).at(-1)).toEqual({ activity: false, action: 'discard' })
  expect(feed(batch, 2, true).every(({ activity }) => !activity)).toBe(true)
  expect(feed(batch, 98, false).at(-1)?.action).toBe('discard')
  expect(feed(batch, 3, true).at(-1)).toEqual({ activity: true, action: undefined })
  expect(feed(batch, 96, false).every(({ action }) => !action)).toBe(true)
  expect(batch.pushFrame(false).action).toBe('send')
})

it('waits for eight seconds of voiced frames, excluding shorter pauses', () => {
  const batch = new CaptureBatch(true)
  expect(feed(batch, 100, false).every(({ action }) => action === 'discard')).toBe(true)
  expect(feed(batch, 100, true).every(({ action }) => !action)).toBe(true)
  expect(feed(batch, 25, false).every(({ action }) => !action)).toBe(true)
  expect(feed(batch, 99, true).every(({ action }) => !action)).toBe(true)
  expect(batch.pushFrame(true).action).toBe('send')
  expect(batch.pushFrame(false).action).toBe('discard')
})

it('flushes speech after two seconds of silence and rejects isolated noise on the next batch', () => {
  const batch = new CaptureBatch(true)
  expect(feed(batch, 65, true).every(({ action }) => !action)).toBe(true)
  expect(feed(batch, 49, false).every(({ action }) => !action)).toBe(true)
  expect(batch.pushFrame(false).action).toBe('send')
  expect(feed(batch, 2, true).every(({ activity }) => !activity)).toBe(true)
  expect(batch.pushFrame(false).action).toBe('discard')
})

it('bounds a longer batch with sparse speech at 24 seconds', () => {
  const batch = new CaptureBatch(true)
  expect(batch.maxSamples).toBe(24 * AUDIO_SAMPLE_RATE)
  for (let second = 0; second < 24; second++) {
    expect(feed(batch, 3, true).every(({ action }) => !action)).toBe(true)
    expect(feed(batch, 22, false).at(-1)?.action).toBe(second === 23 ? 'send' : undefined)
  }
})

it('the worklet zeroes a discarded quiet buffer without posting samples', async () => {
  const postMessage = vi.fn()
  const registered = vi.fn()
  vi.stubGlobal('sampleRate', AUDIO_SAMPLE_RATE)
  vi.stubGlobal('registerProcessor', registered)
  vi.stubGlobal('AudioWorkletProcessor', class { port = { postMessage } })
  try {
    await import('../src/speech/capture.worklet')
    const Processor = registered.mock.calls[0]?.[1] as new () => {
      process(inputs: Float32Array[][]): boolean; samples: Float32Array
    }
    const worklet = new Processor()
    worklet.process([[new Float32Array(4 * AUDIO_SAMPLE_RATE).fill(0.002)]])
    expect(postMessage).not.toHaveBeenCalled()
    expect(worklet.samples.every(sample => sample === 0)).toBe(true)
  } finally {
    vi.unstubAllGlobals()
  }
})
