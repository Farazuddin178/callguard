import { Tensor, type AutomaticSpeechRecognitionPipeline, type PreTrainedTokenizer } from '@huggingface/transformers'
import { expect, it } from 'vitest'
import { hasExcludedScript, transcribeWhisperChunk, whisperScriptProcessors } from '../src/speech/whisper-script'

it('excludes Arabic script for Hindi and keeps Devanagari and Latin text', () => {
  expect(hasExcludedScript('اب ﷲ ﺍ', 'hi')).toBe(true)
  expect(hasExcludedScript('नमस्ते OTP', 'hi')).toBe(false)
  expect(hasExcludedScript('hello', 'en')).toBe(false)
})

it('continues past a chunk where Whisper produces an empty token sequence', async () => {
  const transcriber = (async () => {
    throw new Error('token_ids must be a non-empty array of integers.')
  }) as unknown as AutomaticSpeechRecognitionPipeline
  await expect(transcribeWhisperChunk(transcriber, new Float32Array(16_000), 'en')).resolves.toBe('')
})

it('masks both complete tokens and Arabic characters split across byte-level tokens', () => {
  const decoded = ['Hi', 'ا', '�', '�', '�']
  const tokenizer = {
    all_special_ids: [],
    model: { vocab: ['H', 'XY', 'X', 'Y', 'Z'] },
    decoder: { byte_decoder: { H: 0x48, X: 0xd8, Y: 0xa7, Z: 0x80 } },
    decode: ([id]: number[]) => decoded[id!],
  } as unknown as PreTrainedTokenizer

  const processor = whisperScriptProcessors(tokenizer, 'hi')!
  const scores = new Float32Array(10)
  const logits = new Tensor('float32', scores, [2, 5])
  expect(processor([[0n], [2n]], logits)).toBe(logits)
  expect([...scores]).toEqual([0, -Infinity, 0, 0, 0, 0, -Infinity, 0, -Infinity, -Infinity])
  expect(whisperScriptProcessors(tokenizer, 'en')).toBeUndefined()
})
