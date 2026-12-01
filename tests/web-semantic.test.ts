import { afterEach, describe, expect, it, vi } from 'vitest'
import { predictSemanticCall, predictSemanticHeads, validContextHeads, type SemanticHeads } from '../src/detect/semantic-heads'
import { recentSemanticText } from '../src/detect/semantic-input'
import type { SemanticRequest, SemanticResponse } from '../src/detect/semantic-protocol'
import { WebSemanticScorer } from '../src/detect/web-semantic-scorer'
import { scoreTranscript } from '../src/detect/score'
import { getModelCategoryExplanation } from '../src/i18n'

const heads: SemanticHeads = {
  schemaVersion: 1,
  configHash: '0'.repeat(64),
  input: { prefix: '', maxTokens: 8 },
  scam: { weights: [4, -4], bias: 0 },
  categories: [
    { id: 'threats', weights: [3, -3], bias: 0 },
    { id: 'isolation', weights: [-2, 2], bias: 0 },
  ],
  thresholds: { careful: 0.4, red: 0.9 },
}

class StubWorker {
  onmessage?: (event: MessageEvent<SemanticResponse>) => void
  onerror?: () => void
  postMessage = vi.fn<(message: SemanticRequest) => void>()
  terminate = vi.fn()

  emit(response: SemanticResponse) {
    this.onmessage?.(new MessageEvent('message', { data: response }))
  }

  produce(embedding: Float32Array) {
    this.emit({ type: 'result', prediction: predictSemanticHeads(embedding, heads), timing: { backend: 'wasm', inferenceMs: 1 } })
  }
}

afterEach(() => vi.useRealTimers())

describe('web semantic scorer', () => {
  it('keeps the latest words when the phrase exceeds the live token budget', () => {
    const count = (text: string) => text.split(/\s+/).length + 3
    expect(recentSemanticText('थोड़ा इंतज़ार कीजिए', count, 7)).toBe('थोड़ा इंतज़ार कीजिए')
    expect(recentSemanticText('बहुत देर से इंतज़ार किया चालान भेजो', count, 6)).toMatch(/चालान भेजो$/)
    expect(count(recentSemanticText('बहुत देर से इंतज़ार किया चालान भेजो', count, 6))).toBeLessThanOrEqual(6)
  })

  it('uses a tiny encoder fixture to raise and explain a model-only red warning', () => {
    const prediction = predictSemanticHeads(Float32Array.of(1, 0), heads)
    expect(prediction.probability).toBeCloseTo(0.98201379)
    expect(prediction.categories[0]?.probability).toBeCloseTo(0.95257413)
    const risk = scoreTranscript('The next thing you hear will change everything.', prediction)
    expect(risk).toMatchObject({ level: 'scam-likely', rules: [], modelCategories: ['threats'] })
    expect(getModelCategoryExplanation('threats', 'en')).toContain('threatening arrest')
    expect(getModelCategoryExplanation('threats', 'hi')).toContain('गिरफ्तारी')
    expect(scoreTranscript('A neighbour is downstairs.', predictSemanticHeads(Float32Array.of(0, 1), heads)).level).toBe('safe')
  })

  it('uses the retrained tactic head only for live call predictions', () => {
    const contextual: SemanticHeads = { ...heads, context: { segments: 3, scam: { weights: [1, 0], bias: 0 },
      categories: [{ id: 'threats', weights: [-3, 3], bias: 0 }] } }
    const embedding = Float32Array.of(1, 0)
    const message = predictSemanticHeads(embedding, contextual)
    const call = predictSemanticHeads(embedding, contextual, true)
    expect(message).toEqual(predictSemanticHeads(embedding, heads))
    expect(call.probability).toBeCloseTo(.73105858)
    expect(call.categories[0]?.probability).toBeCloseTo(.04742587)
    expect(call.categories[1]).toEqual(message.categories[1])
  })

  it('uses the configured contexts for the main and genuine heads on the shared encoder', async () => {
    const bundle: SemanticHeads = { ...heads, policy: { genuineVeto: { confidence: .8 } },
      context: { segments: 2, scam: heads.scam, veto: { segments: 3, scam: heads.scam } } }
    const encode = vi.fn(async (text: string) => text.includes('first') ? Float32Array.of(0, 1) : Float32Array.of(1, 0))
    expect(validContextHeads(bundle)).toBe(true)
    const result = await predictSemanticCall(['first', 'second', 'third'], bundle, encode)
    expect(encode.mock.calls).toEqual([['second\nthird'], ['first\nsecond\nthird']])
    expect(result.probability).toBeCloseTo(.98201379)
    expect(result.genuineProbability).toBeCloseTo(.98201379)
    encode.mockClear()
    await predictSemanticCall(['second', 'third'], bundle, encode)
    expect(encode.mock.calls).toEqual([['second\nthird']])
  })

  it('keeps the primary prediction when optional genuine inference fails', async () => {
    const bundle: SemanticHeads = { ...heads, policy: { genuineVeto: { confidence: .8 } },
      context: { segments: 2, scam: heads.scam, veto: { segments: 3, scam: heads.scam } } }
    const embed = Float32Array.of(1, 0)
    const encode = vi.fn<(text: string) => Promise<Float32Array>>()
      .mockResolvedValueOnce(embed).mockRejectedValueOnce(new Error('Optional inference unavailable'))
    expect(await predictSemanticCall(['first', 'second', 'third'], bundle, encode))
      .toEqual(predictSemanticHeads(embed, bundle, true))
  })

  it('submits only the latest window and starts predictions at least 500 ms apart', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    const worker = new StubWorker()
    const scorer = new WebSemanticScorer(() => worker as unknown as Worker)
    const onPrediction = vi.fn()
    scorer.score('first window', onPrediction)
    scorer.score('second window', onPrediction)
    expect(worker.postMessage.mock.calls.map(([event]) => event.type)).toEqual(['load'])
    worker.emit({ type: 'ready' })
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'predict', text: 'second window' })
    scorer.score('third window', onPrediction)
    scorer.score('latest window', onPrediction)
    worker.produce(Float32Array.of(1, 0))
    vi.advanceTimersByTime(499)
    expect(worker.postMessage).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(1)
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'predict', text: 'latest window' })
    scorer.dispose()
    worker.produce(Float32Array.of(0, 1))
    expect(onPrediction).toHaveBeenCalledOnce()
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('calls the fallback for active and queued windows when inference fails', () => {
    const worker = new StubWorker()
    const scorer = new WebSemanticScorer(() => worker as unknown as Worker)
    const onPrediction = vi.fn()
    const onUnavailable = vi.fn()
    worker.emit({ type: 'ready' })
    scorer.score('active window', onPrediction, onUnavailable)
    scorer.score('queued window', onPrediction, onUnavailable)
    worker.emit({ type: 'error' })
    scorer.score('later window', onPrediction, onUnavailable)
    expect(onUnavailable).toHaveBeenCalledTimes(3)
    expect(onPrediction).not.toHaveBeenCalled()
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('keeps a pending final ahead of a newer partial', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    const worker = new StubWorker()
    const scorer = new WebSemanticScorer(() => worker as unknown as Worker)
    const onPrediction = vi.fn()
    scorer.score('final segment', onPrediction, undefined, true)
    scorer.score('new partial', onPrediction)
    worker.emit({ type: 'ready' })
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'predict', text: 'final segment' })
    worker.produce(Float32Array.of(1, 0))
    vi.advanceTimersByTime(500)
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'predict', text: 'new partial' })
    scorer.dispose()
  })
})
