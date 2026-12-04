import { BookOpen, Gear as SettingsIcon, Headphones, List } from '@phosphor-icons/react'
import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from 'react'
import { getCopy, type Copy } from '../i18n'
import { normalizeFamilyNumber, type Settings } from '../settings'
import { whisperModelSize } from '../speech/whisper-model'
import { AndroidCallOptions } from './android-call-options'
import { LandingDetails, LandingFooter } from './landing-details'
import { LandingHero } from './landing-hero'
import { CallStory, usePageReader } from './landing-guide'
import { GuardPrompt } from './phone'
import { LanguagePicker, TopBar } from './guard-ui'
import { SampleWaveform } from './sample-waveform'
import { TryIt } from './try-it'
import './landing.css'
import { Button } from './ui/button'

type HomeProps = {
  copy: Copy
  settings: Settings
  update: (patch: Partial<Settings>) => void
  start: () => void
  mockSpeech: boolean
  practiceRoute: boolean
  notice?: string
  hasError: boolean
  muted: boolean
  android: boolean
}

const ScamGame = lazy(() => import('./scam-game'))

function HomeTopBar({ copy, settings, update, page, openSettings }: Pick<HomeProps, 'copy' | 'settings' | 'update'> & {
  page: RefObject<HTMLElement | null>; openSettings: () => void
}) {
  const menu = useRef<HTMLDialogElement>(null)
  const reader = usePageReader({ copy, language: settings.language, page })

  useEffect(() => {
    const narrow = matchMedia('(max-width: 36rem)')
    function closeOnDesktop() {
      if (!narrow.matches) menu.current?.close()
    }
    narrow.addEventListener('change', closeOnDesktop)
    return () => narrow.removeEventListener('change', closeOnDesktop)
  }, [])

  return <>
    <TopBar copy={copy} microphone={false} navigation compactNavigation tools={<>
      <div className="topbar-language">
        <LanguagePicker copy={copy} language={settings.language} change={language => update({ language })} compact />
      </div>
      <div className="topbar-desktop-tools">
        {reader}
        <Button variant="ghost" onClick={openSettings}><SettingsIcon aria-hidden="true" />{copy.settings}</Button>
      </div>
      <Button className="mobile-menu-trigger" variant="outline" aria-haspopup="dialog" aria-controls="mobile-menu"
        onClick={() => menu.current?.showModal()}><List aria-hidden="true" />{copy.menu}</Button>
    </>} />
    <dialog ref={menu} id="mobile-menu" className="sheet mobile-menu" aria-labelledby="mobile-menu-title"
      onKeyDown={event => {
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('a[href], button')
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (event.shiftKey ? document.activeElement !== first : document.activeElement !== last) return
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target?.focus()
      }}>
      <h2 id="mobile-menu-title">{copy.menu}</h2>
      <Button asChild variant="ghost"><a href="#/guide" onClick={() => menu.current?.close()}><BookOpen aria-hidden="true" />{copy.guide.title}</a></Button>
      {reader}
      <Button variant="ghost" onClick={() => {
        menu.current?.close()
        openSettings()
      }}><SettingsIcon aria-hidden="true" />{copy.settings}</Button>
      <form method="dialog"><Button className="w-full" type="submit" variant="outline">{copy.close}</Button></form>
    </dialog>
  </>
}

export function Home({ copy, settings, update, start, mockSpeech, practiceRoute, notice, hasError, muted, android }: HomeProps) {
  const [panel, setPanel] = useState<'guard' | 'settings' | 'privacy' | 'cloud' | null>(null)
  const downloadNotice = !mockSpeech && whisperModelSize(settings.language) === 'small' ? copy.clip.largerDownload : undefined

  const page = useRef<HTMLElement>(null)

  return (
    <>
      <HomeTopBar key={settings.language} copy={copy} settings={settings} update={update} page={page} openSettings={() => setPanel('settings')} />
      <main ref={page} className="landing-main">
        {muted && <div className="page-width"><AndroidCallOptions copy={copy} muted /></div>}
        <div className="hero-band">
          <LandingHero key={settings.language} copy={copy} language={settings.language} start={() => setPanel('guard')}
            practiceRoute={practiceRoute} notice={notice} hasError={hasError} />
        </div>
        <div className="landing-content page-width">
          <section className="demo-video" aria-labelledby="demo-video-title">
            <div className="demo-video-copy">
              <h2 id="demo-video-title" data-read>{copy.demoVideo.title}</h2>
              <p id="demo-video-description" data-read>{copy.demoVideo.description}</p>
              <ul className="demo-video-highlights" role="list">
                {copy.demoVideo.highlights.map(item => <li key={item} data-read>{item}</li>)}
              </ul>
              <details>
                <summary>{copy.demoVideo.transcript}</summary>
                <ol>{copy.demoVideo.steps.map(step => <li key={step}>{step}</li>)}</ol>
              </details>
            </div>
            <div className="demo-video-frame">
              <video controls muted playsInline preload="none" aria-labelledby="demo-video-title"
                aria-describedby="demo-video-description" poster="/media/callguard-demo-poster.webp">
                <source src="/media/callguard-demo.webm" type="video/webm" />
                <source src="/media/callguard-demo.mp4" type="video/mp4" />
              </video>
            </div>
          </section>
          {android && !muted && <section aria-labelledby="android-call-title">
            <h2 id="android-call-title">{copy.androidWeb.title}</h2>
            <AndroidCallOptions copy={copy} />
          </section>}
          <section className="guide-preview" aria-labelledby="guide-preview-title">
            <BookOpen aria-hidden="true" />
            <div><h2 id="guide-preview-title" data-read>{copy.guide.title}</h2><p data-read>{copy.guide.preview}</p></div>
            <Button asChild variant="outline"><a href="#/guide">{copy.guide.open}</a></Button>
          </section>
          <CallStory copy={copy} />
          <Suspense fallback={null}><ScamGame key={settings.language} copy={copy} language={settings.language} /></Suspense>
          <TryIt key={settings.language} copy={copy} language={settings.language} />
          <section className="clip-strip" aria-labelledby="clip-link-title">
            <SampleWaveform />
            <div>
              <h2 id="clip-link-title" data-read>{copy.clip.title}</h2>
              <p data-read>{copy.landing.clipSummary}</p>
              <Button asChild variant="outline"><a href="#/check-clip">{copy.landing.clipLink}</a></Button>
            </div>
          </section>
          <section className="languages-section" aria-labelledby="language-showcase">
            <h2 id="language-showcase" data-read>{copy.landing.languages}</h2>
            <dl>{(['hi', 'en'] as const).map(lang =>
              <div key={lang} lang={lang}><dt>{copy.languageNames[lang]}</dt><dd>{getCopy(lang).hangUp}</dd></div>)}</dl>
          </section>
          <LandingDetails copy={copy} openPrivacy={() => setPanel('privacy')} />
        </div>
        {panel && <dialog
          className="sheet"
          ref={dialog => {
            if (!dialog || dialog.open) return
            dialog.showModal()
            if (panel === 'privacy') {
              dialog.querySelector<HTMLElement>('#panel-title')?.focus({ preventScroll: true })
              dialog.scrollTop = 0
            }
          }}
          onClose={() => setPanel(null)}
          aria-labelledby="panel-title"
        >
          <h2 id="panel-title" tabIndex={panel === 'privacy' ? -1 : undefined}>
            {panel === 'guard' ? copy.practice.realCall : panel === 'settings' ? copy.settings : panel === 'cloud' ? copy.cloudSetting : copy.privacy}
          </h2>
          {panel === 'guard' ? <>
            {android && <AndroidCallOptions copy={copy} onTry={() => setPanel(null)} />}
            <GuardPrompt copy={copy} downloadNotice={downloadNotice} start={() => {
              setPanel(null)
              start()
            }} />
          </> : panel === 'settings' ? (
            <div className="panel-content">
              <label className="toggle">
                <input type="checkbox" role="switch" checked={!!settings.cloudAI}
                  onChange={event => {
                    if (event.target.checked) setPanel('cloud')
                    else update({ cloudAI: false })
                  }} />
                <span>{copy.cloudSetting}</span>
                <span className="toggle-state" aria-hidden="true"><span className="toggle-track" />
                  {settings.cloudAI ? copy.switchOn : copy.switchOff}
                </span>
              </label>
              <label className="toggle">
                <input type="checkbox" role="switch" checked={settings.familyAlert} aria-describedby="family-help"
                  onChange={event => update({ familyAlert: event.target.checked })} />
                <span>{copy.familySetting}</span>
                <span className="toggle-state" aria-hidden="true">
                  <span className="toggle-track" />
                  {settings.familyAlert ? copy.switchOn : copy.switchOff}
                </span>
              </label>
              <p id="family-help">{copy.familyHelp}</p>
              {settings.familyAlert && <div className="field">
                <label htmlFor="family-number">{copy.familyNumber}</label>
                <input id="family-number" type="tel" autoComplete="off" aria-describedby="number-help" value={settings.familyNumber}
                  onChange={event => update({ familyNumber: normalizeFamilyNumber(event.target.value) })} />
                <p id="number-help">{copy.familyNumberHelp}</p>
              </div>}
              <Button asChild variant="outline" className="w-full">
                <a href="#/speech-check"><Headphones aria-hidden="true" />{copy.speechCheck}</a>
              </Button>
            </div>
          ) : panel === 'cloud' ? (
            <div className="panel-content">
              <p>{copy.cloudConsent}</p>
              <Button autoFocus onClick={() => { update({ cloudAI: true }); setPanel('settings') }}>{copy.cloudEnable}</Button>
              <Button variant="outline" onClick={() => setPanel('settings')}>{copy.cloudCancel}</Button>
            </div>
          ) : (
            <div className="panel-content">
              <p>{copy.privacyListening}</p>
              <p>{copy.privacyLocal}</p>
              <p>{copy.privacyMemory}</p>
              <p>{copy.privacyDownload}</p>
              <p>{copy.privacySettings}</p>
              <p>{copy.privacyFamily}</p>
              <p>{copy.cloudConsent}</p>
            </div>
          )}
          {panel !== 'cloud' && <form method="dialog"><Button className="w-full" type="submit" variant={panel === 'guard' ? 'outline' : undefined}>{copy.close}</Button></form>}
        </dialog>}
      </main>
      <LandingFooter copy={copy} />
    </>
  )
}
