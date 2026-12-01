import { predictScamProbability } from '../detect/model'
import { inspectCallWindow, LiveCallDecision, scoreLiveFallback } from '../detect/live-call'
import { scoreTranscript, type RiskResult } from '../detect/score'
import type { SemanticTiming } from '../detect/semantic-protocol'
import type { SemanticScorer } from '../detect/web-semantic-scorer'
import type { ModelProgress, SpeechError, SpeechMetrics, SpeechSource } from '../speech/types'
import { askCloud } from '../cloud/client'
import { CloudPolicy } from '../cloud/policy'
import { cloudExcerpt, CLOUD_CONFIDENCE, type CloudLanguage } from '../cloud/privacy'
import type { CloudAnswer } from '../cloud/response'

const SILENCE_MS = 60_000
const WINDOW_CHARS = 2400

type SessionState = {
  phase: 'idle' | 'preparing' | 'listening'
  microphoneActive: boolean
  risk: RiskResult
  timedOut?: boolean
  error?: SpeechError
  progress?: ModelProgress
  metrics?: SpeechMetrics
  semanticTiming?: SemanticTiming
  cloudPending?: boolean
  cloudAnswer?: CloudAnswer
}

function initialState(): SessionState {
  return { phase: 'idle', microphoneActive: false, risk: scoreTranscript('') }
}

export class GuardSession {
  private state = initialState()
  private readonly listeners = new Set<() => void>()
  private active?: { source: SpeechSource; semantic?: SemanticScorer; modelActive: boolean; call: LiveCallDecision; lastAt: number;
    recent: { text: string; at: number }[]; cloud?: {
      lang: CloudLanguage; policy: CloudPolicy; abort: AbortController; finals: { text: string; at: number }[]; revision: number
    } }
  private timer?: ReturnType<typeof setTimeout>
  private finals: { text: string; at: number }[] = []
  private partialText = ''

  getSnapshot = () => this.state

  getTranscript = () => [...this.finals.map(segment => segment.text), this.partialText].join(' ').trim().slice(-WINDOW_CHARS)

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  start(source: SpeechSource, createSemantic?: () => SemanticScorer, cloudLanguage?: CloudLanguage) {
    if (this.active) return
    const active = {
      source, semantic: createSemantic?.(), modelActive: false, call: new LiveCallDecision(), lastAt: -Infinity, recent: [],
      cloud: cloudLanguage && { lang: cloudLanguage, policy: new CloudPolicy(), abort: new AbortController(), finals: [], revision: 0 },
    }
    this.active = active
    this.update({ ...initialState(), phase: 'preparing' })
    try {
      source.start({
        onPartial: text => { if (this.active === active) this.receive(text, false) },
        onFinal: text => { if (this.active === active) this.receive(text, true) },
        onActivity: () => { if (this.active === active) this.resetTimer() },
        onMicrophone: microphoneActive => {
          if (this.active === active) this.update({ microphoneActive })
        },
        onReady: () => {
          if (this.active !== active) return
          this.resetTimer()
          this.update({ phase: 'listening', progress: undefined })
        },
        onError: error => { if (this.active === active) this.end({ error }) },
        onProgress: progress => { if (this.active === active) this.update({ progress }) },
        onMetrics: metrics => { if (this.active === active) this.update({ metrics }) },
      })
    } catch {
      if (this.active === active) this.end({ error: 'microphone' })
    }
  }

  stop = () => this.end({})

  ask = () => { void this.requestCloud(true) }

  private async requestCloud(manual: boolean) {
    const cloud = this.active?.cloud
    if (!cloud || this.state.phase !== 'listening' || this.state.cloudPending) return
    const now = performance.now()
    cloud.finals = cloud.finals.filter(segment => now - segment.at <= SILENCE_MS)
    const text = cloudExcerpt(cloud.finals.map(segment => segment.text).join(' '))
    if (!text || navigator.onLine === false || !cloud.policy.take(now, cloud.revision, this.state.risk.level, manual)) return
    this.update({ cloudPending: true })
    const answer = await askCloud(text, cloud.lang, cloud.abort.signal)
    if (this.active?.cloud !== cloud) return
    const risk = this.state.risk
    const escalates = answer?.verdict === 'scam' && answer.confidence >= CLOUD_CONFIDENCE
    const show = escalates || (answer?.verdict === 'genuine' ? risk.level === 'careful' : risk.level !== 'scam-likely')
    this.update({ cloudPending: false, ...(answer && show ? { cloudAnswer: answer } : {}),
      ...(escalates ? { risk: { ...risk, score: Math.max(70, risk.score), level: 'scam-likely' } } : {}) })
  }

  private cloudFinal(at: number) {
    const cloud = this.active?.cloud
    if (!cloud) return
    cloud.policy.record(at, this.state.risk.level)
    void this.requestCloud(false)
  }

  private resetTimer() {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.end({ timedOut: true }), SILENCE_MS)
  }

  private receive(text: string, final: boolean) {
    const active = this.active
    const window = text.trim().slice(-WINDOW_CHARS)
    if (!active) return
    const at = Math.max(performance.now(), active.lastAt + .001)
    active.lastAt = at
    this.finals = this.finals.filter(segment => at - segment.at <= SILENCE_MS)
    this.partialText = final ? '' : window
    if (final && window) {
      if (active.cloud) {
        active.cloud.finals = active.cloud.finals.filter(segment => at - segment.at <= SILENCE_MS)
        active.cloud.finals.push({ text: text.trim(), at })
        active.cloud.revision++
      }
      this.finals.push({ text: window, at })
      let remaining = WINDOW_CHARS
      for (let i = this.finals.length - 1; i >= 0; i--) {
        remaining -= this.finals[i]!.text.length + 1
        if (remaining <= 0) { this.finals = this.finals.slice(i); break }
      }
    }
    if (!active.modelActive) this.recordFallback()
    if (!window) return
    const preceding = active.recent.filter(segment => at - segment.at <= SILENCE_MS).slice(-2)
    const previous = preceding[preceding.length - 1]?.text
    const context = [...preceding, { text: window, at }]
    if (final) active.recent = context
    if (active.semantic) {
      const preview = active.call.score(inspectCallWindow(window, null, 0, previous), at, final)
      if (active.modelActive) this.recordRisk(preview)
    }
    if (!final) return
    if (!active.modelActive) this.cloudFinal(at)
    active.semantic?.score(window, (prediction, timing) => {
      if (this.active !== active) return
      if (!active.semantic) return
      if (!active.modelActive) {
        active.call.reset()
        if (this.state.risk.level !== 'scam-likely') this.state = { ...this.state, risk: initialState().risk }
      }
      active.modelActive = true
      this.recordRisk(active.call.score(inspectCallWindow(window, prediction, 0, previous), at, final, prediction.policy?.live), timing)
      if (at === active.cloud?.finals.at(-1)?.at) this.cloudFinal(at)
    }, () => {
      if (this.active !== active) return
      active.semantic?.dispose()
      active.semantic = undefined
      active.modelActive = false
      active.call.reset()
      if (this.state.risk.level !== 'scam-likely') this.state = { ...this.state, risk: initialState().risk }
      this.recordFallback()
    }, final, context.map(segment => segment.text))
  }

  private recordFallback() {
    const transcript = this.getTranscript()
    this.recordRisk(scoreLiveFallback(transcript, predictScamProbability(transcript)))
  }

  private recordRisk(latest: RiskResult, semanticTiming?: SemanticTiming) {
    const previous = this.state.risk
    if (previous.callEvidence || latest.callEvidence) {
      this.update({ risk: previous.level === 'scam-likely' ? previous : latest,
        semanticTiming: semanticTiming ?? this.state.semanticTiming })
      return
    }
    const rules = new Map(previous.rules.map(rule => [rule.id, rule]))
    for (const rule of latest.rules) rules.set(rule.id, rule)
    const peak = latest.score > previous.score ? latest : previous
    const risk = { ...peak, rules: Array.from(rules.values()) }
    this.update({ risk, semanticTiming: semanticTiming ?? this.state.semanticTiming })
  }

  private end(outcome: Pick<SessionState, 'error' | 'timedOut'>) {
    const active = this.active
    if (!active) return
    this.active = undefined
    active.cloud?.abort.abort()
    if (active.cloud) active.cloud.finals.length = 0
    clearTimeout(this.timer)
    this.timer = undefined
    this.finals.length = 0
    this.partialText = ''
    active.recent.length = 0
    active.call.reset()
    try {
      active.semantic?.dispose()
      active.source.stop()
    } finally {
      this.state = initialState()
      this.update(outcome)
    }
  }

  private update(patch: Partial<SessionState>) {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
}
