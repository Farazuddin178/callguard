import { expect, it, vi } from 'vitest'
import { isAndroidBrowser, SilentMic } from '../src/speech/silent-mic'

it.each([
  ['Mozilla/5.0 (Linux; Android 16; Pixel 7) AppleWebKit/537.36 Chrome/158.0 Mobile Safari/537.36', true],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158.0 Safari/537.36', false],
  ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', false],
] as const)('scopes the zero-sample exception to Android (%s)', (userAgent, android) => {
  expect(isAndroidBrowser(userAgent)).toBe(android)
})

it('reports only after three seconds of continuous exact-zero microphone samples', () => {
  const samplesPerSecond = 48_000
  const mic = new SilentMic(3 * samplesPerSecond)
  expect(mic.push(new Float32Array(3 * samplesPerSecond - 1))).toBe(false)
  expect(mic.push(Float32Array.of(0.00001))).toBe(false)
  expect(mic.push(new Float32Array(3 * samplesPerSecond - 1))).toBe(false)
  expect(mic.push(Float32Array.of(0))).toBe(true)
  expect(mic.push(new Float32Array(3 * samplesPerSecond))).toBe(false)
})

it('allows the worklet to keep running through zero samples outside Android', async () => {
  const emit = vi.fn()
  let Worklet: (new (options: AudioWorkletNodeOptions) => { process(input: Float32Array[][]): boolean }) | undefined
  vi.stubGlobal('sampleRate', 16_000)
  vi.stubGlobal('AudioWorkletProcessor', class { readonly port = { postMessage: emit } })
  vi.stubGlobal('registerProcessor', (_name: string, processor: typeof Worklet) => { Worklet = processor })
  try {
    await import('../src/speech/capture.worklet')
    expect(Worklet).toBeDefined()
    const zeros = [[new Float32Array(48_000)]]
    const desktop = new Worklet!({ processorOptions: { detectMuted: isAndroidBrowser('Windows NT') } })
    expect(desktop.process(zeros)).toBe(true)
    expect(emit).not.toHaveBeenCalled()
    const android = new Worklet!({ processorOptions: { detectMuted: isAndroidBrowser('Android 16') } })
    expect(android.process(zeros)).toBe(false)
    expect(emit).toHaveBeenCalledExactlyOnceWith({ type: 'muted' })
  } finally {
    vi.unstubAllGlobals()
  }
})
