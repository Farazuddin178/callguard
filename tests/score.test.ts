import { describe, expect, it } from 'vitest'
import { scoreTranscript } from '../src/detect/score'

describe('risk scoring', () => {
  it.each([
    ['Click the link.', 0.2, 29, 'safe'],
    ['Click the link.', 0.25, 30, 'careful'],
    ['We will arrest you.', 0.95, 69, 'careful'],
    ['We will arrest you.', 1, 70, 'scam-likely'],
  ] as const)('classifies %s with model probability %s', (transcript, probability, score, level) => {
    expect(scoreTranscript(transcript, probability)).toMatchObject({ score, level })
  })

  it('caps model input and keeps model-only results below a red alert', () => {
    expect(scoreTranscript('', 2)).toEqual({ score: 20, level: 'safe', rules: [] })
    for (const probability of [-1, Number.NaN, Infinity, -Infinity]) {
      expect(scoreTranscript('', probability)).toEqual({ score: 0, level: 'safe', rules: [] })
    }
  })

  it('clamps the combined score while keeping every distinct hit', () => {
    const transcript = 'Read out the OTP. Read out the OTP. You are under digital arrest.'
    const result = scoreTranscript(transcript)
    expect(result.score).toBe(100)
    expect(result.rules.map(({ id }) => id)).toEqual(['sensitive-information-request', 'digital-arrest'])
    expect(scoreTranscript(transcript)).toEqual(result)
  })

  it('combines weaker signals from an authority claim and a directed legal threat', () => {
    expect(scoreTranscript('I am calling from the Cyber Cell.').level).toBe('careful')
    expect(scoreTranscript('We will arrest you.').level).toBe('careful')
    expect(scoreTranscript('I am calling from the Cyber Cell. We will arrest you.').level)
      .toBe('scam-likely')
  })

  it.each([
    'Click https://account.example.org/review.',
    'Call +91-0000000042.',
    'Call +91-0000000042 or click https://contact.example.org/help.',
  ])('keeps a supplied route alone at Careful or below for %s', text => {
    expect(scoreTranscript(text, 1).level).toBe('careful')
  })

  it.each([
    ['Your broadband account has been suspended. Open https://service.example.org/restore.', 'link-request', 'message-restriction'],
    ['Your subscription will be suspended. Dial +91-0000000042.', 'callback-request', 'message-restriction'],
    ['Complete the review at https://profile.example.org/update by midnight.', 'link-request', 'time-pressure'],
    ['Call +91-0000000042 by midnight.', 'callback-request', 'time-pressure'],
    ['A handling fee must be paid. Click https://dispatch.example.org/pay.', 'link-request', 'upfront-fee'],
    ['Pay a processing charge. Dial +91-0000000042.', 'callback-request', 'upfront-fee'],
    ['Confirm your bank account number at https://profile.example.org/update.', 'link-request', 'message-detail-request'],
    ['Call +91-0000000042 and confirm your IFSC.', 'callback-request', 'message-detail-request'],
    ['Approve the incoming request to release the refund. Open https://refund.example.org/claim.', 'link-request', 'payment-to-receive'],
    ['Call +91-0000000042. Accept the collect request to receive your credit.', 'callback-request', 'payment-to-receive'],
  ])('flags a supplied route with a corroborating tactic in %s', (text, route, tactic) => {
    const result = scoreTranscript(text)
    expect(result.level).toBe('scam-likely')
    expect(result.rules.map(({ id }) => id)).toEqual(expect.arrayContaining([route, tactic]))
  })
})
