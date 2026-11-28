import { expect, it } from 'vitest'
import { filterWhisperText } from '../src/speech/whisper-text'

const quiet = new Float32Array(64).fill(0.002)
const voiced = new Float32Array(64).fill(0.03)

it('drops the reported speech tags even on voiced batches and preserves surrounding words', () => {
  for (const text of ['[INAUDIBLE]', '[inaudible]', '[BLANK_AUDIO]', '(music)', '(background noise) [SILENCE]']) {
    expect(filterWhisperText(text, voiced)).toBe('')
  }
  expect(filterWhisperText('[INAUDIBLE] Tell me your OTP (music).', voiced)).toBe('Tell me your OTP.')
  expect(filterWhisperText('Call the bank (at the branch).', voiced)).toBe('Call the bank (at the branch).')
})

it('discards the reported Hindi and Telugu loops and other dominant repeats', () => {
  for (const text of [
    '?? ?? ?? ?? ?? ?? ?? ?', '?? ???? ?? ???? ?? ???? ?', '?? ?? ?? ?? ?? ?? ?', '?? ????? ??? ??? ??? ?',
    '?Ni, bangu ghatalauw ? ni, ni, ni, ni, ?', '? ????work, ? ????work, ?',
    'प्रदा प्रदा प्रदा प्रदा', 'నాకు చెప్పండి నాకు చెప్పండి నాకు చెప్పండి నాకు చెప్పండి',
    'go to jail go to jail go to jail',
  ]) {
    expect(filterWhisperText(text, voiced)).toBe('')
  }
  expect(filterWhisperText('No, no. Please tell me your OTP.', voiced)).toBe('No, no. Please tell me your OTP.')
  const transcript = 'नमस्ते आपके नाम पर पार्सल रोका है। प्रदा प्रदा प्रदा प्रदा प्रदा उसमें नशीले पदार्थ मिले हैं।'
  expect(filterWhisperText(transcript, voiced)).toBe(transcript)
})

it('drops the reported quiet fillers and preserves them when clearly voiced', () => {
  for (const text of ['you', 'Okay.', "I'm sure that's a great question.", 'Yes, we are.', 'Nascar',
    'I love you.', 'Bye bye.', 'Thank you.', 'Thanks for watching!', 'धन्यवाद।', 'చూసినందుకు ధన్యవాదాలు!']) {
    expect(filterWhisperText(text, quiet)).toBe('')
    expect(filterWhisperText(text, voiced)).toBe(text)
  }
  expect(filterWhisperText('.', quiet)).toBe('')
  expect(filterWhisperText('Thank you. You are under digital arrest.', quiet)).toBe('Thank you. You are under digital arrest.')
  expect(filterWhisperText('You are under', quiet)).toBe('You are under')
})
