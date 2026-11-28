import { afterEach, expect, it, vi } from 'vitest'
import { pickLocalVoice, readerVoiceWaitMs, speakLocally } from '../src/speech/local-voices'
import { speakWarning } from '../src/speech/speech-warning'

const voice = (lang: string, localService = true): SpeechSynthesisVoice => ({
  lang, localService, name: lang, voiceURI: lang, default: false,
})

const android = ['en_IN', 'en_US', 'hi_IN', 'hi_IN_#Latn', 'te_IN', 'bn_IN', 'zh_CN_#Hans'].map(tag => voice(tag))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('chooses local regional voices from the Android language tags', () => {
  const [english, american, hindi, latinHindi, telugu, bengali, chinese] = android
  expect(pickLocalVoice([american!, ...android], 'en')).toBe(english)
  expect(pickLocalVoice(android, 'hi')).toBe(hindi)
  expect(pickLocalVoice(android, 'te')).toBe(telugu)
  expect(pickLocalVoice([latinHindi!, bengali!, chinese!], 'hi')).toBe(latinHindi)
  expect(pickLocalVoice([voice('hi_IN', false), bengali!, chinese!], 'hi')).toBeUndefined()
})

it('recognizes standard locales with scripts and falls back within the same language', () => {
  const regional = voice('hi-Deva-IN')
  const fallback = voice('en-GB')
  expect(pickLocalVoice([voice('hi-Latn'), regional], 'hi')).toBe(regional)
  expect(pickLocalVoice([voice('en-IN', false), fallback], 'en')).toBe(fallback)
  expect(pickLocalVoice([voice('te-Latn-IN')], 'te')?.lang).toBe('te-Latn-IN')
  expect(pickLocalVoice([voice('hi')], 'hi')?.lang).toBe('hi')
  expect(pickLocalVoice([voice('en-US'), voice('hi-IN')], 'te')).toBeUndefined()
})

class Utterance {
  voice?: SpeechSynthesisVoice
  lang?: string
  onend?: () => void
  onerror?: () => void
  constructor(readonly text: string) {}
}

function mockSynthesis() {
  const events = new EventTarget()
  const synthesis = Object.assign(events, {
    getVoices: vi.fn<() => SpeechSynthesisVoice[]>().mockReturnValue([]),
    speak: vi.fn<(utterance: Utterance) => void>(),
    cancel: vi.fn(),
  })
  vi.stubGlobal('window', { speechSynthesis: synthesis, SpeechSynthesisUtterance: Utterance })
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  return synthesis
}

it.each([['en', 'en-IN'], ['hi', 'hi-IN'], ['te', 'te-IN']] as const)(
  'speaks the %s warning when Android voices first arrive, exactly once', (language, locale) => {
    const synthesis = mockSynthesis()
    const cancel = speakWarning('Hang up', language)
    expect(synthesis.speak).not.toHaveBeenCalled()
    synthesis.getVoices.mockReturnValue(android)
    synthesis.dispatchEvent(new Event('voiceschanged'))
    synthesis.dispatchEvent(new Event('voiceschanged'))
    expect(synthesis.speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'Hang up', lang: locale }))
    cancel()
    expect(synthesis.cancel).toHaveBeenCalledOnce()
  },
)

it('waits for a reader voice, then queues the text once and drops the timeout', () => {
  vi.useFakeTimers()
  const synthesis = mockSynthesis()
  const complete = vi.fn()
  const cancel = speakLocally(['first', 'next'], 'hi', { rate: 0.85, waitMs: readerVoiceWaitMs, complete })
  vi.advanceTimersByTime(readerVoiceWaitMs - 1)
  expect(complete).not.toHaveBeenCalled()
  synthesis.getVoices.mockReturnValue([voice('hi_IN_#Latn')])
  synthesis.dispatchEvent(new Event('voiceschanged'))
  expect(synthesis.speak.mock.calls[0]?.[0]).toMatchObject({ text: 'first', lang: 'hi-IN', rate: 0.85 })
  synthesis.speak.mock.calls[0]?.[0].onend?.()
  expect(synthesis.speak.mock.calls[1]?.[0].text).toBe('next')
  synthesis.speak.mock.calls[1]?.[0].onend?.()
  vi.advanceTimersByTime(readerVoiceWaitMs)
  expect(complete).toHaveBeenCalledExactlyOnceWith('finished')
  cancel()
  expect(synthesis.cancel).not.toHaveBeenCalled()
})

it('times out a reader without a local voice and ignores later events', () => {
  vi.useFakeTimers()
  const synthesis = mockSynthesis()
  const complete = vi.fn()
  speakLocally(['page'], 'te', { rate: 0.9, waitMs: readerVoiceWaitMs, complete })
  vi.advanceTimersByTime(readerVoiceWaitMs)
  expect(complete).toHaveBeenCalledExactlyOnceWith('unavailable')
  synthesis.getVoices.mockReturnValue(android)
  synthesis.dispatchEvent(new Event('voiceschanged'))
  expect(synthesis.speak).not.toHaveBeenCalled()
})

it.each(['ready', 'late'] as const)('uses a %s local voice when the engine has no event methods', availability => {
  vi.useFakeTimers()
  const synthesis = mockSynthesis()
  const { getVoices, speak, cancel } = synthesis
  vi.stubGlobal('window', { speechSynthesis: { getVoices, speak, cancel }, SpeechSynthesisUtterance: Utterance })
  if (availability === 'ready') getVoices.mockReturnValue(android)
  const stop = speakLocally(['caption'], 'te', { rate: 0.85, waitMs: readerVoiceWaitMs })
  if (availability === 'late') {
    expect(speak).not.toHaveBeenCalled()
    getVoices.mockReturnValue(android)
    vi.advanceTimersByTime(100)
  }
  expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: 'caption', lang: 'te-IN' }))
  stop()
  vi.runOnlyPendingTimers()
  expect(vi.getTimerCount()).toBe(0)
})

it('cancels an unresolved voice request without stopping unrelated audio', () => {
  vi.useFakeTimers()
  const synthesis = mockSynthesis()
  const complete = vi.fn()
  const cancel = speakLocally(['page'], 'en', { rate: 0.9, waitMs: readerVoiceWaitMs, complete })
  cancel()
  synthesis.getVoices.mockReturnValue(android)
  synthesis.dispatchEvent(new Event('voiceschanged'))
  vi.advanceTimersByTime(readerVoiceWaitMs)
  expect(synthesis.speak).not.toHaveBeenCalled()
  expect(synthesis.cancel).not.toHaveBeenCalled()
  expect(complete).not.toHaveBeenCalled()
})
