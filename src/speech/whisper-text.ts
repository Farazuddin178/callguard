import { VOICE_RMS_THRESHOLD } from './whisper-protocol.ts'

const nonSpeech = new Set([
  'inaudible', 'unintelligible', 'blank audio', 'audio missing', 'no speech', 'music', 'background music',
  'noise', 'background noise', 'silence', 'laughter', 'applause', 'crosstalk',
])

const quietFillers = new Set([
  'i love you', 'bye bye', 'goodbye', 'thank you', 'thanks for watching', 'you', 'okay',
  'i m sure that s a great question', 'yes we are', 'nascar',
  'बाय बाय', 'अलविदा', 'धन्यवाद', 'शुक्रिया', 'देखने के लिए धन्यवाद', 'मैं तुमसे प्यार करता हूँ', 'मैं तुमसे प्यार करती हूँ',
  'బై బై', 'ధన్యవాదాలు', 'చూసినందుకు ధన్యవాదాలు', 'చూసినందుకు కృతజ్ఞతలు', 'నేను నిన్ను ప్రేమిస్తున్నాను',
])

function isRepetitionLoop(tokens: string[], damagedText: boolean) {
  const maxWidth = Math.min(6, Math.floor(tokens.length / 2))
  for (let width = 1; width <= maxWidth; width++) {
    for (let start = 0; start + 2 * width <= tokens.length; start++) {
      let end = start + width
      while (end < tokens.length && tokens[end] === tokens[start + (end - start) % width]) end++
      const run = end - start
      const repeats = Math.floor(run / width)
      // Keep short repeats inside a longer, useful transcription.
      if (repeats >= 4 && run >= tokens.length / 2) return true
      if (repeats >= 3 && run >= tokens.length * 0.75) return true
      if (damagedText && repeats >= 2 && run === tokens.length) return true
    }
  }
  return false
}

export function filterWhisperText(text: string, samples: Float32Array) {
  const words = text.normalize('NFC').replace(/\[[\p{L}\p{M} _-]+\]|\([\p{L}\p{M} _-]+\)/gu, tag => {
    const label = tag.slice(1, -1).toLowerCase().trim().replace(/[ _-]+/g, ' ')
    return nonSpeech.has(label) ? ' ' : tag
  }).replace(/\s+/g, ' ').replace(/\s+([,.!?।])/gu, '$1').trim()

  const tokens = words.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)
  if (!tokens || isRepetitionLoop(tokens, /\?{2,}|\ufffd/u.test(words))) return ''
  if (quietFillers.has(tokens.join(' '))) {
    let energy = 0
    for (const sample of samples) energy += sample * sample
    if (energy <= samples.length * VOICE_RMS_THRESHOLD ** 2) return ''
  }
  return words
}
