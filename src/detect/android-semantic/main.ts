import wasm from '../../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url'
import mjs from '../../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url'
import { loadSemanticModel } from '../semantic-runtime'

window.addEventListener('unhandledrejection', event => event.preventDefault())

// The native host transfers this port only to the packaged page's exact origin.
window.addEventListener('message', async (event: MessageEvent<unknown>) => {
  const port = event.ports[0]
  if (event.data !== 'connect' || !port) return
  try {
    const model = await loadSemanticModel({
      baseUrl: new URL('../scam-model/', location.href).href,
      wasmPaths: { wasm: new URL(wasm, location.href).href, mjs: new URL(mjs, location.href).href },
      preferGpu: false,
      wasmThreads: 1,
      cache: false,
    })
    port.onmessage = async (request: MessageEvent<unknown>) => {
      if (typeof request.data !== 'string') return
      try {
        const segments: unknown = JSON.parse(request.data)
        if (!Array.isArray(segments) || segments.length < 1 || segments.length > 3
          || !segments.every(segment => typeof segment === 'string')) throw new Error('Invalid call context')
        port.postMessage(JSON.stringify(await model.predictCall(segments)))
      } catch {
        port.postMessage('failed')
      }
    }
    port.postMessage('ready')
  } catch {
    port.postMessage('failed')
  }
}, { once: true })
