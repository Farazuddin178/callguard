import { expect, it } from 'vitest'
import { CallAccumulation } from '../src/detect/call-accumulation'
import { scoreTranscript, type SemanticPrediction } from '../src/detect/score'

const model: SemanticPrediction = {
  probability: 0.7, thresholds: { careful: 0.35, red: 0.85 },
  categories: [{ id: 'credentials', probability: 0.85 }, { id: 'remote-access', probability: 0.77 }],
  policy: { accumulation: { count: 2, recent: 3, minScore: 55 } },
}

function observe(session: CallAccumulation, text: string, at: number, prediction = model) {
  return session.observe(text, at, prediction, scoreTranscript(text, prediction))
}

it('requires two distinct supporting windows and permits one intervening window', () => {
  const session = new CallAccumulation()
  expect(observe(session, 'First movement.', 0).level).toBe('careful')
  expect(observe(session, 'FIRST movement!', 3000).level).toBe('careful')
  expect(observe(session, 'Are you there?', 7000, { ...model, probability: 0.1 }).level).toBe('safe')
  expect(observe(session, 'Second movement.', 12000)).toMatchObject({
    score: 70, level: 'scam-likely', modelCategories: ['credentials', 'remote-access'],
  })
})

it('expires evidence after 60 seconds and clears it on reset', () => {
  const session = new CallAccumulation()
  observe(session, 'First movement.', 10)
  expect(observe(session, 'Second movement.', 60_011).level).toBe('careful')
  expect(observe(session, 'Another revision.', 60_010).level).toBe('careful')
  session.reset()
  expect(observe(session, 'Third movement.', 30).level).toBe('careful')
})
