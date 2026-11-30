import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GuardSession } from '../src/session/guard-session'
import type { SpeechCallbacks, SpeechSource } from '../src/speech/types'

class TestSource implements SpeechSource {
  callbacks!: SpeechCallbacks
  stop = vi.fn()

  start(callbacks: SpeechCallbacks) {
    this.callbacks = callbacks
  }

  ready() {
    this.callbacks.onMicrophone(true)
    this.callbacks.onReady()
  }
}

describe('guard session', () => {
  let session: GuardSession
  let source: TestSource

  beforeEach(() => {
    vi.useFakeTimers()
    session = new GuardSession()
    source = new TestSource()
    session.start(source)
  })

  afterEach(() => {
    session.stop()
    vi.useRealTimers()
  })

  it('counts 60 seconds from the last speech activity and clears the session', () => {
    vi.advanceTimersByTime(90_000)
    expect(session.getSnapshot().phase).toBe('preparing')
    source.ready()
    vi.advanceTimersByTime(59_999)
    source.callbacks.onActivity()
    vi.advanceTimersByTime(59_999)
    expect(session.getSnapshot().phase).toBe('listening')
    source.callbacks.onFinal('You are under digital arrest.')
    vi.advanceTimersByTime(1)
    expect(session.getSnapshot()).toMatchObject({ phase: 'idle', microphoneActive: false, timedOut: true })
    expect(session.getTranscript()).toBe('')
    expect(source.stop).toHaveBeenCalledOnce()
  })

  it('stops the source, clears partial and final text and ignores late callbacks', () => {
    source.ready()
    source.callbacks.onFinal('We are calling from your bank.')
    source.callbacks.onPartial('Send me your OTP.')
    expect(session.getTranscript()).toBe('We are calling from your bank. Send me your OTP.')
    session.stop()
    source.callbacks.onFinal('This came back after Stop.')
    source.callbacks.onMicrophone(true)
    source.callbacks.onActivity()
    expect(session.getTranscript()).toBe('')
    expect(session.getSnapshot()).toEqual({
      phase: 'idle', microphoneActive: false, risk: { level: 'safe', score: 0, rules: [] },
    })
    expect(source.stop).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('scores replacements for partial text and escalates as more speech comes in', () => {
    source.ready()
    source.callbacks.onPartial('Hello, this is the police.')
    expect(session.getSnapshot().risk.level).toBe('careful')
    source.callbacks.onPartial('I am calling from the police station.')
    expect(session.getTranscript()).toBe('I am calling from the police station.')
    source.callbacks.onFinal('Hello, this is the police.')
    source.callbacks.onFinal('You are under digital arrest.')
    expect(session.getSnapshot().risk.level).toBe('scam-likely')
    expect(session.getSnapshot().risk.rules.map(rule => rule.id)).toContain('digital-arrest')
    expect(session.getSnapshot().risk.callEvidence).toBeUndefined()
  })

  it('keeps the fallback warning as text leaves the rolling window', () => {
    source.ready()
    const transcript = 'Send me your OTP.'
    source.callbacks.onFinal(transcript)
    const peak = session.getSnapshot().risk
    expect(peak).toMatchObject({ level: 'scam-likely', rules: [expect.objectContaining({ id: 'sensitive-information-request' })] })
    source.callbacks.onFinal('Hello. '.repeat(500))
    const recent = session.getTranscript()
    expect(recent).not.toContain('OTP')
    expect(recent.length).toBeLessThanOrEqual(2400)
    source.callbacks.onFinal('Hello, this is the police.')
    expect(session.getSnapshot().risk.score).toBe(peak.score)
    expect(session.getSnapshot().risk.rules).toEqual(expect.arrayContaining(peak.rules))

    session.stop()
    session.start(new TestSource())
    expect(session.getSnapshot().risk).toEqual({ level: 'safe', score: 0, rules: [] })
  })

  it('switches from rolling fallback to model scoring and returns to rolling fallback on failure', () => {
    session.stop()
    const scorer = { score: vi.fn(), dispose: vi.fn() }
    session.start(source, () => scorer)
    source.ready()
    source.callbacks.onFinal('I am calling from the police.')
    expect(session.getSnapshot().risk.level).toBe('careful')
    scorer.score.mock.lastCall?.[1]({ probability: .01, thresholds: { careful: .3, red: .8 }, categories: [] },
      { backend: 'wasm', inferenceMs: 1 })
    source.callbacks.onFinal('Do not tell your family.')
    expect(session.getSnapshot().risk.level).toBe('careful')
    scorer.score.mock.lastCall?.[2]()
    expect(session.getSnapshot().risk.level).toBe('scam-likely')
    expect(session.getSnapshot().risk.callEvidence).toBeUndefined()
  })

  it('caps a single model window and ignores a completed prediction after Stop', () => {
    session.stop()
    const scorer = { score: vi.fn(), dispose: vi.fn() }
    session.start(source, () => scorer)
    source.ready()
    source.callbacks.onFinal('The next thing you hear will change everything.')
    expect(session.getSnapshot().risk.level).toBe('safe')
    const prediction = {
      probability: 0.96, thresholds: { careful: 0.4, red: 0.92 },
      categories: [{ id: 'threats', probability: 0.93 }],
    }
    const timing = { backend: 'wasm', inferenceMs: 11 }
    scorer.score.mock.lastCall?.[1](prediction, timing)
    expect(session.getSnapshot()).toMatchObject({
      risk: { level: 'careful', rules: [], modelCategories: ['threats'] }, semanticTiming: timing,
    })
    session.stop()
    scorer.score.mock.lastCall?.[1](prediction, timing)
    expect(scorer.dispose).toHaveBeenCalledOnce()
    expect(session.getTranscript()).toBe('')
    expect(session.getSnapshot().risk.level).toBe('safe')
  })

  it('accumulates finalized segments and keeps interim revisions out of the count', () => {
    session.stop()
    const now = vi.spyOn(performance, 'now')
    const scorer = { score: vi.fn(), dispose: vi.fn() }
    const prediction = {
      probability: 0.7, thresholds: { careful: 0.35, red: 0.85 },
      categories: [{ id: 'threats', probability: 0.85 }],
      policy: { live: { count: 2, modelScore: 55, weakScore: 30, tacticThreshold: .94, weakMatch: false, splitRules: false } },
    }
    try {
      session.start(source, () => scorer)
      source.ready()
      now.mockReturnValue(1000)
      source.callbacks.onPartial('The package is there')
      expect(scorer.score).not.toHaveBeenCalled()
      scorer.score.mock.lastCall?.[1](prediction, { backend: 'wasm', inferenceMs: 11 })
      now.mockReturnValue(2000)
      source.callbacks.onFinal('The package is there.')
      scorer.score.mock.lastCall?.[1](prediction, { backend: 'wasm', inferenceMs: 11 })
      expect(session.getSnapshot().risk.level).toBe('careful')
      now.mockReturnValue(8000)
      source.callbacks.onFinal('We can talk tomorrow.')
      expect(scorer.score.mock.lastCall?.[0]).toBe('We can talk tomorrow.')
      expect(scorer.score.mock.lastCall?.[4]).toEqual(['The package is there.', 'We can talk tomorrow.'])
      scorer.score.mock.lastCall?.[1](prediction, { backend: 'wasm', inferenceMs: 11 })
      expect(session.getSnapshot().risk.level).toBe('scam-likely')
    } finally {
      now.mockRestore()
    }
  })

  it('keeps model corroboration when a later strong window arrives', () => {
    session.stop()
    const scorer = { score: vi.fn(), dispose: vi.fn() }
    session.start(source, () => scorer)
    source.ready()
    const model = {
      probability: 0.96, thresholds: { careful: 0.4, red: 0.92 },
      policy: { live: { count: 2, modelScore: 70, weakScore: 30, tacticThreshold: .94, weakMatch: false, splitRules: false } },
      categories: [{ id: 'impersonation', probability: 0.98 }, { id: 'isolation', probability: 0.97 }],
    }
    source.callbacks.onFinal('Stand by for the next instruction.')
    scorer.score.mock.lastCall?.[1](model, { backend: 'wasm', inferenceMs: 11 })
    source.callbacks.onFinal('The next item is ready.')
    scorer.score.mock.lastCall?.[1](model, { backend: 'wasm', inferenceMs: 11 })
    expect(session.getSnapshot().risk.score).toBe(70)
    const risk = session.getSnapshot().risk
    source.callbacks.onFinal('Send me your OTP.')
    expect(session.getSnapshot().risk).toEqual(risk)
    expect(risk.callEvidence?.map(item => item.window)).toEqual([1, 2])
  })
})
