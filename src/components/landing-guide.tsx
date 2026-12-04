import { Microphone, PhoneIncoming, SpeakerHigh, Warning } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { Copy } from '../i18n'
import { readerVoiceWaitMs, speakLocally } from '../speech/local-voices'
import type { SpeechLanguage } from '../speech/types'
import { PhoneFrame } from './phone'
import { Button } from './ui/button'

export function usePageReader({ copy, language, page }: {
  copy: Copy; language: SpeechLanguage; page: React.RefObject<HTMLElement | null>
}) {
  const [status, setStatus] = useState<'idle' | 'reading' | 'unavailable'>('idle')
  const reading = useRef<{ cancel?: () => void } | null>(null)
  useEffect(() => () => {
    reading.current?.cancel?.()
    reading.current = null
  }, [language])

  function toggle() {
    if (reading.current) {
      reading.current.cancel?.()
      reading.current = null
      setStatus('idle')
      return
    }
    if (!page.current) return
    const parts = Array.from(page.current.querySelectorAll<HTMLElement>('[data-read]'), node => node.textContent ?? '').filter(Boolean)
    const request: { cancel?: () => void } = {}
    reading.current = request
    setStatus('reading')
    request.cancel = speakLocally(parts, language, {
      rate: 0.9,
      waitMs: readerVoiceWaitMs,
      complete: outcome => {
        if (reading.current !== request) return
        reading.current = null
        setStatus(outcome === 'finished' ? 'idle' : 'unavailable')
      },
    })
  }

  return <div className="page-reader">
    <Button variant="ghost" onClick={toggle}><SpeakerHigh aria-hidden="true" />{status === 'reading' ? copy.landing.stopRead : copy.landing.read}</Button>
    {status === 'unavailable' && <p role="status">{copy.landing.noVoice}</p>}
  </div>
}

const storyIcons = [PhoneIncoming, SpeakerHigh, Microphone, Warning]

export function CallStory({ copy }: { copy: Copy }) {
  return <section className="call-story" aria-labelledby="how-title">
    <h2 id="how-title" data-read>{copy.landing.works}</h2>
    <ol className="story-steps" role="list">
      {copy.landing.steps.map((step, index) => {
        const Icon = storyIcons[index]
        return <li key={step}>
          <span className="story-number" aria-hidden="true">{index + 1}</span>
          <div className="story-phone" data-warning={index === storyIcons.length - 1} aria-hidden="true">
            <PhoneFrame>{Icon && <Icon weight="bold" />}</PhoneFrame>
          </div>
          <h3 data-read>{step}</h3>
        </li>
      })}
    </ol>
    <div className="story-note">
      <SpeakerHigh aria-hidden="true" />
      <div><p data-read>{copy.speaker}</p><p data-read>{copy.landing.honest}</p></div>
    </div>
  </section>
}
