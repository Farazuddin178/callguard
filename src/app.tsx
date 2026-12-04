import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Listening, RedAlert } from './components/guard-screens'
import { TopBar } from './components/guard-ui'
import { CheckClip } from './components/check-clip'
import { Home } from './components/home'
import { focusTryIt, tryItRoute } from './components/android-call-options'
import { SpeechCheck } from './components/speech-check'
import { WebSemanticScorer } from './detect/web-semantic-scorer'
import { getCopy } from './i18n'
import { GuardSession } from './session/guard-session'
import { loadSettings, saveSettings, type Settings } from './settings'
import { MockSpeechSource, recordingLines } from './speech/mock'
import { isAndroidBrowser } from './speech/silent-mic'
import { speakWarning } from './speech/speech-warning'
import { WhisperSpeechSource } from './speech/whisper'
import { CLOUD_CONFIDENCE } from './cloud/privacy'

const HowToGuide = lazy(() => import('./components/how-to-guide'))
const createSemanticScorer = () => new WebSemanticScorer(undefined, true)

export function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [session] = useState(() => new GuardSession())
  const [testMode, setTestMode] = useState(false)
  const [route, setRoute] = useState(() => location.hash)
  const checkPage = route === '#/speech-check'
  const clipPage = route === '#/check-clip'
  const guidePage = route === '#/guide'
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const copy = getCopy(settings.language)
  const mock = (import.meta.env.MODE === 'test' || import.meta.env.MODE === 'demo')
    && new URLSearchParams(location.search).get('speech') === 'mock'
  const recording = import.meta.env.MODE === 'demo' && mock
  const active = state.phase !== 'idle'
  const red = !checkPage && !clipPage && !guidePage && active && state.risk.level === 'scam-likely'
  const answer = state.cloudAnswer
  const cloudRed = answer?.verdict === 'scam' && answer.confidence >= CLOUD_CONFIDENCE
  const cloudMessage = answer && (cloudRed || (!red && (answer.verdict !== 'genuine' || state.risk.level === 'careful')))
    ? (cloudRed ? copy.cloudScam : answer.verdict === 'genuine' ? copy.cloudGenuine : copy.cloudUnsure)
      .replace('{reason}', () => answer[`reason_${settings.language}`].trim().replace(/[.!?।]+$/, ''))
    : undefined
  const screen = checkPage ? 'check' : clipPage ? 'clip' : guidePage ? 'guide' : red ? 'alert' : active ? 'live' : 'home'
  const lastScreen = useRef(screen)
  const android = isAndroidBrowser(navigator.userAgent)
  const muted = android && state.error === 'muted'
  const notice = state.error && state.error !== 'muted' ? copy.errors[state.error] : state.timedOut ? copy.silence : undefined

  useEffect(() => {
    if (route === tryItRoute) focusTryIt()
  }, [route])

  useEffect(() => {
    document.documentElement.lang = settings.language
  }, [settings.language])

  useEffect(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices()
    function navigate() {
      session.stop()
      setRoute(location.hash)
    }
    function stopWhenHidden() {
      if (document.hidden) session.stop()
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('pagehide', session.stop)
    document.addEventListener('visibilitychange', stopWhenHidden)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('pagehide', session.stop)
      document.removeEventListener('visibilitychange', stopWhenHidden)
      session.stop()
    }
  }, [session])

  useLayoutEffect(() => {
    if (lastScreen.current === screen) return
    lastScreen.current = screen
    window.scrollTo(0, 0)
    document.getElementById('screen-title')?.focus({ preventScroll: true })
  }, [screen])

  useEffect(() => {
    if (!red || testMode) return
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(180)
    if (!cloudRed) return speakWarning(copy.warning, settings.language)
  }, [red, testMode, cloudRed, copy.warning, settings.language])

  useEffect(() => {
    if (cloudMessage && !testMode) return speakWarning(cloudMessage, settings.language)
  }, [cloudMessage, settings.language, testMode])

  function update(patch: Partial<Settings>) {
    const next = { ...settings, ...patch }
    setSettings(next)
    saveSettings(next)
  }

  function guard() {
    setTestMode(mock)
    const mockLines = recording ? recordingLines : new URLSearchParams(location.search).get('cloud-test') === '1'
      ? ['Your KYC has expired.', 'Your account will be blocked today.'] : copy.demoLines
    session.start(mock ? new MockSpeechSource(mockLines, true, recording ? 7_000 : undefined)
      : new WhisperSpeechSource(settings.language, undefined, { detectMuted: android }), mock ? undefined : createSemanticScorer,
    settings.cloudAI ? settings.language : undefined)
  }

  const screenProps = { copy, settings, state, stop: session.stop, ask: settings.cloudAI ? session.ask : undefined, cloudMessage }
  const navigation = screen === 'home' || screen === 'clip' || screen === 'guide'
  return (
    <div className={red ? 'app-shell alert-shell' : navigation ? 'app-shell landing' : 'app-shell'}>
      {screen !== 'home' && <TopBar copy={copy} microphone={state.microphoneActive} cloudPending={state.cloudPending} navigation={navigation} guidePage={guidePage} test={!navigation && !checkPage && active && testMode} />}
      {screen === 'check' ? <SpeechCheck {...screenProps} update={update} transcript={session.getTranscript()}
        start={() => session.start(new WhisperSpeechSource(settings.language, settings.modelSize), createSemanticScorer)} />
        : screen === 'clip' ? <CheckClip copy={copy} settings={settings} />
        : screen === 'guide' ? <Suspense fallback={null}><HowToGuide copy={copy} language={settings.language} change={language => update({ language })} /></Suspense>
        : screen === 'alert' ? <RedAlert {...screenProps} />
          : screen === 'live' ? <Listening {...screenProps} demoTranscript={recording ? session.getTranscript() : undefined} />
            : <Home copy={copy} settings={settings} update={update} start={guard} mockSpeech={mock} practiceRoute={route === '#/practice'}
                notice={notice} hasError={!!state.error} muted={muted} android={android} />}
    </div>
  )
}
