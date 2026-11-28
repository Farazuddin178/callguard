import type { SpeechLanguage } from './types'

function voiceLocale(tag: string) {
  const normalized = tag.trim().replaceAll('_', '-').split('#')[0]!
  const [, language, region] = /^([a-z]{2,3})(?=-|$)(?:-[a-z]{4}(?=-|$))?(?:-([a-z]{2}|\d{3})(?=-|$))?/iu.exec(normalized) ?? []
  return { language: language?.toLowerCase(), region: region?.toUpperCase() }
}

export function pickLocalVoice(voices: readonly SpeechSynthesisVoice[], language: SpeechLanguage) {
  let fallback: SpeechSynthesisVoice | undefined
  for (const voice of voices) {
    if (!voice.localService) continue
    const locale = voiceLocale(voice.lang)
    if (locale.language !== language) continue
    if (locale.region === 'IN') return voice
    fallback ??= voice
  }
  return fallback
}

export const readerVoiceWaitMs = 2000

export function speakLocally(parts: readonly string[], language: SpeechLanguage, options: {
  rate: number
  waitMs?: number
  complete?: (outcome: 'finished' | 'unavailable') => void
}) {
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    options.complete?.('unavailable')
    return () => {}
  }
  const synthesis = window.speechSynthesis
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopWatching: (() => void) | undefined
  let active = true
  let current: SpeechSynthesisUtterance | undefined

  function stopWaiting() {
    stopWatching?.()
    stopWatching = undefined
    clearTimeout(timer)
  }

  function finish(outcome: 'finished' | 'unavailable') {
    stopWaiting()
    active = false
    current = undefined
    options.complete?.(outcome)
  }

  function speakWhenReady() {
    if (!active || current) return
    const voice = pickLocalVoice(synthesis.getVoices(), language)
    if (!voice) return
    stopWaiting()
    const selectedVoice = voice
    const { region } = voiceLocale(selectedVoice.lang)

    function speakNext(index: number) {
      if (!active) return
      const text = parts[index]
      if (text === undefined) {
        finish('finished')
        return
      }
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.voice = selectedVoice
      utterance.lang = region ? `${language}-${region}` : language
      utterance.rate = options.rate
      utterance.onend = () => { if (current === utterance) speakNext(index + 1) }
      utterance.onerror = () => { if (current === utterance) finish('unavailable') }
      current = utterance
      synthesis.speak(utterance)
    }

    speakNext(0)
  }

  speakWhenReady()
  if (active && !current) {
    if (typeof synthesis.addEventListener === 'function' && typeof synthesis.removeEventListener === 'function') {
      synthesis.addEventListener('voiceschanged', speakWhenReady)
      stopWatching = () => synthesis.removeEventListener('voiceschanged', speakWhenReady)
    } else {
      const poll = setInterval(speakWhenReady, 100)
      stopWatching = () => clearInterval(poll)
    }
    if (options.waitMs !== undefined) timer = setTimeout(() => {
      speakWhenReady()
      if (active && !current) finish('unavailable')
    }, options.waitMs)
  }

  return () => {
    active = false
    stopWaiting()
    const wasSpeaking = current !== undefined
    current = undefined
    if (wasSpeaking) synthesis.cancel()
  }
}
