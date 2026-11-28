import { describe, expect, it, vi } from 'vitest'
import { hasUnexpectedScript, prefersWebGpu, realTimeFactor, shouldRetryOnWasm, wasmThreadCount } from '../src/speech/whisper-backend'
import type { SpeechMetrics } from '../src/speech/types'
import { whisperModelFor } from '../src/speech/whisper-model'

it('shares Base, Small, and the optional Telugu fine-tune across speech surfaces', () => {
  const fineTune = '/models/callguard-telugu-q8'
  expect(whisperModelFor('auto', fineTune)).toEqual({ size: 'base', modelId: undefined })
  expect(whisperModelFor('en', fineTune)).toEqual({ size: 'base', modelId: undefined })
  expect(whisperModelFor('hi', fineTune)).toEqual({ size: 'small', modelId: undefined })
  expect(whisperModelFor('te', fineTune)).toEqual({ size: 'small', modelId: fineTune })
})

describe('Whisper backend selection', () => {
  it('uses the mobile client hint ahead of the primary pointer', () => {
    const coarse = vi.fn(() => true)
    const desktop = { gpu: {}, userAgentData: { mobile: false } }
    const mobile = { gpu: {}, userAgentData: { mobile: true } }
    expect(prefersWebGpu(desktop, coarse)).toBe(true)
    expect(prefersWebGpu(mobile, coarse)).toBe(false)
    expect(coarse).not.toHaveBeenCalled()
    expect(prefersWebGpu({ gpu: {} }, coarse)).toBe(false)
    expect(prefersWebGpu({ gpu: {} }, () => false)).toBe(true)
    expect(prefersWebGpu({}, () => false)).toBe(false)
  })

  it('uses at most four threads in isolation and at least one on low-core devices', () => {
    expect(wasmThreadCount(false, 8)).toBe(1)
    expect(wasmThreadCount(true, 8)).toBe(4)
    expect(wasmThreadCount(true, 3)).toBe(2)
    expect(wasmThreadCount(true, 1)).toBe(1)
  })
})

describe('Whisper result validation', () => {
  it('accepts Latin, digits, punctuation and only the selected Indic script', () => {
    expect(hasUnexpectedScript('“Cafe\u0301, OTP 1930?”', 'en')).toBe(false)
    expect(hasUnexpectedScript('नमस्ते। OTP १९३०', 'hi')).toBe(false)
    expect(hasUnexpectedScript('తెలుగు, OTP ౧౯౩౦!', 'te')).toBe(false)
    expect(hasUnexpectedScript('', 'en')).toBe(false)
    expect(hasUnexpectedScript('Hello नमस्ते', 'en')).toBe(true)
    expect(hasUnexpectedScript('नमस्ते తెలుగు', 'hi')).toBe(true)
    expect(hasUnexpectedScript('తెలుగు नमस्ते', 'te')).toBe(true)
    for (const text of ['Washreu العربية', 'Bom safer 本', 'Smiтh', 'word �']) {
      expect(hasUnexpectedScript(text, 'en')).toBe(true)
    }
  })

  it('retries GPU output for a script violation or more than three seconds per second of audio', () => {
    const fast = { backend: 'webgpu', audioSeconds: 4, loadMs: 1, transcriptionMs: 12_000 } satisfies SpeechMetrics
    const slow = { ...fast, transcriptionMs: 29_808 }
    expect(realTimeFactor(slow)).toBeCloseTo(7.452)
    expect(realTimeFactor({ backend: 'wasm', loadMs: 1 })).toBeUndefined()
    expect(shouldRetryOnWasm('Hello', 'en', fast)).toBe(false)
    expect(shouldRetryOnWasm('Hello', 'en', slow)).toBe(true)
    expect(shouldRetryOnWasm('Hello नमस्ते', 'en', fast)).toBe(true)
    expect(shouldRetryOnWasm('Hello नमस्ते', 'en', { ...slow, backend: 'wasm' })).toBe(false)
  })
})
