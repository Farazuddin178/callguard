import { wasmThreadCount } from '../speech/whisper-backend'
import type { SemanticRequest, SemanticResponse } from './semantic-protocol'
import { loadSemanticModel } from './semantic-runtime'

const discardDiagnostic = () => {}
Object.assign(self.console, {
  debug: discardDiagnostic,
  error: discardDiagnostic,
  info: discardDiagnostic,
  log: discardDiagnostic,
  warn: discardDiagnostic,
})

let model: Awaited<ReturnType<typeof loadSemanticModel>> | undefined

function send(response: SemanticResponse) {
  self.postMessage(response)
}

async function handle(request: SemanticRequest) {
  try {
    if (request.type === 'load') {
      model = await loadSemanticModel({
        baseUrl: new URL('/scam-model/', self.location.origin).href,
        wasmPaths: request.wasmPaths,
        wasmThreads: wasmThreadCount(self.crossOriginIsolated, navigator.hardwareConcurrency),
        preferGpu: request.preferGpu && 'gpu' in navigator,
        cache: true,
      })
      send({ type: 'ready' })
      return
    }
    if (!model) throw new Error('Scam model unavailable')
    const started = performance.now()
    const prediction = request.context ? await model.predictCall(request.context) : await model.predict(request.text, request.preferRecent)
    send({ type: 'result', prediction, timing: { backend: model.backend, inferenceMs: performance.now() - started } })
  } catch {
    send({ type: 'error' })
  }
}

self.addEventListener('message', (event: MessageEvent<SemanticRequest>) => { void handle(event.data) })
