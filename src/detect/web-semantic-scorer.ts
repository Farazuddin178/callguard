import semanticWorkerUrl from './semantic.worker?worker&url'
import { wasmPaths } from '../speech/speech-assets'
import type { SemanticPrediction } from './score'
import type { SemanticRequest, SemanticResponse, SemanticTiming } from './semantic-protocol'

const SCORE_INTERVAL_MS = 500
type OnPrediction = (prediction: SemanticPrediction, timing: SemanticTiming) => void

export interface SemanticScorer {
  score(text: string, onPrediction: OnPrediction, onUnavailable?: () => void, finalized?: boolean, context?: readonly string[]): void
  dispose(): void
}

type Request = { text: string; onPrediction: OnPrediction; onUnavailable?: () => void; context?: readonly string[] }

export class WebSemanticScorer implements SemanticScorer {
  private worker?: Worker
  private ready = false
  private pending?: Request
  private pendingFinal?: Request
  private running?: Pick<Request, 'onPrediction' | 'onUnavailable'>
  private timer?: ReturnType<typeof setTimeout>
  private lastStartedAt = -Infinity

  constructor(createWorker = () => new Worker(semanticWorkerUrl, { type: 'module' }), private readonly preferRecent = false) {
    try {
      this.worker = createWorker()
      this.worker.onmessage = (event: MessageEvent<SemanticResponse>) => this.receive(event.data)
      this.worker.onerror = () => this.fail()
      this.send({ type: 'load', wasmPaths, preferGpu: true })
    } catch {
      this.dispose()
    }
  }

  score(text: string, onPrediction: OnPrediction, onUnavailable?: () => void, finalized = false, context?: readonly string[]) {
    if (!this.worker) {
      onUnavailable?.()
      return
    }
    const request = { text, onPrediction, onUnavailable, context }
    if (finalized) {
      this.pendingFinal = request
      this.pending = undefined
    } else this.pending = request
    this.schedule()
  }

  dispose() {
    clearTimeout(this.timer)
    this.timer = undefined
    this.worker?.terminate()
    this.worker = undefined
    this.pendingFinal = this.pending = this.running = undefined
  }

  private send(request: SemanticRequest) {
    this.worker?.postMessage(request)
  }

  private fail() {
    const { running, pending, pendingFinal } = this
    this.dispose()
    running?.onUnavailable?.()
    pendingFinal?.onUnavailable?.()
    pending?.onUnavailable?.()
  }

  private receive(response: SemanticResponse) {
    if (!this.worker) return
    if (response.type === 'error') {
      this.fail()
      return
    }
    if (response.type === 'ready') {
      this.ready = true
    } else {
      const previous = this.running
      this.running = undefined
      previous?.onPrediction(response.prediction, response.timing)
    }
    this.schedule()
  }

  private schedule() {
    const next = this.pendingFinal ?? this.pending
    if (!this.ready || !next || this.running || this.timer) return
    const delay = SCORE_INTERVAL_MS - (performance.now() - this.lastStartedAt)
    if (delay > 0) {
      this.timer = setTimeout(() => {
        this.timer = undefined
        this.schedule()
      }, Math.ceil(delay))
      return
    }
    const { text, onPrediction, onUnavailable, context } = next
    if (this.pendingFinal) this.pendingFinal = undefined
    else this.pending = undefined
    this.running = { onPrediction, onUnavailable }
    this.lastStartedAt = performance.now()
    this.send({ type: 'predict', text, ...(this.preferRecent ? { preferRecent: true } : {}), ...(context && { context }) })
  }
}
