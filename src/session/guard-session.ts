import { predictScamProbability } from '../detect/model'
import { inspectCallWindow, LiveCallDecision } from '../detect/live-call'
import { scoreTranscript, type RiskResult } from '../detect/score'
import type { SemanticTiming } from '../detect/semantic-protocol'
import type { SemanticScorer } from '../detect/web-semantic-scorer'
import type { ModelProgress, SpeechError, SpeechMetrics, SpeechSource } from '../speech/types'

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
}

function initialState(): SessionState {
  return { phase: 'idle', microphoneActive: false, risk: scoreTranscript('') }
}

export class GuardSession {
  private state = initialState()
  private readonly listeners = new Set<() => void>()
  private active?: { source: SpeechSource; semantic?: SemanticScorer; modelActive: boolean; call: LiveCallDecision; lastAt: number;
    recent: { text: string; at: number }[] }
  private timer?: ReturnType<typeof setTimeout>
  private finals: { text: string; at: number }[] = []
  private partialText = ''

  getSnapshot = () => this.state

  getTranscript = () => [...this.finals.map(segment => segment.text), this.partialText].join(' ').trim().slice(-WINDOW_CHARS)

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  start(source: SpeechSource, createSemantic?: () => SemanticScorer) {
    if (this.active) return
    const active = { source, semantic: createSemantic?.(), modelActive: false, call: new LiveCallDecision(), lastAt: -Infinity, recent: [] }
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
    active.semantic?.score(window, (prediction, timing) => {
      if (this.active !== active) return
      if (!active.semantic) return
      if (!active.modelActive) {
        active.call.reset()
        if (this.state.risk.level !== 'scam-likely') this.state = { ...this.state, risk: initialState().risk }
      }
      active.modelActive = true
      this.recordRisk(active.call.score(inspectCallWindow(window, prediction, 0, previous), at, final, prediction.policy?.live), timing)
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
    this.recordRisk(scoreTranscript(transcript, predictScamProbability(transcript)))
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
