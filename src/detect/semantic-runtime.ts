import { AutoModel, AutoTokenizer, env, mean_pooling, Tensor } from '@huggingface/transformers'
import type { SemanticPrediction } from './score'
import { predictSemanticHeads, type SemanticHeads } from './semantic-heads'
import { recentSemanticText, semanticCallText } from './semantic-input'
import { validCallAggregator } from './call-aggregator'

export type SemanticBackend = 'webgpu' | 'wasm'

type RuntimeOptions = {
  baseUrl: string
  wasmPaths: { wasm: string; mjs: string }
  preferGpu: boolean
  wasmThreads: number
  cache: boolean
  signal?: AbortSignal
}

type ModelFile = { path: string; bytes: number; sha256: string }
type Manifest = { schemaVersion: 1; configHash: string; modelId: string; files: ModelFile[]; totalBytes: number }
const requiredPaths = ['config.json', 'heads.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']
const sha256Pattern = /^[a-f0-9]{64}$/

async function requestModelAsset(url: URL, signal: AbortSignal | undefined) {
  const response = await fetch(url, { signal, credentials: 'omit', mode: 'same-origin', redirect: 'error' })
  if (!response.ok) throw new Error('Scam model asset unavailable')
  return response
}

async function loadManifest(url: URL, cache: Cache | undefined, signal: AbortSignal | undefined) {
  let response: Response
  try {
    response = await requestModelAsset(url, signal)
  } catch (error) {
    signal?.throwIfAborted()
    const stored = await cache?.match(url)
    if (!stored) throw error
    response = stored
  }
  const manifest = await response.clone().json() as Manifest
  if (manifest.schemaVersion !== 1 || !sha256Pattern.test(manifest.configHash) ||
    manifest.files.length !== requiredPaths.length ||
    !requiredPaths.every(path => manifest.files.some(file => file.path === path)) ||
    manifest.files.some(file => !sha256Pattern.test(file.sha256) || !Number.isSafeInteger(file.bytes) || file.bytes <= 0) ||
    manifest.totalBytes !== manifest.files.reduce((sum, file) => sum + file.bytes, 0)) {
    throw new Error('Invalid scam model manifest')
  }
  return { manifest, response }
}

async function verifiedFile(base: URL, asset: ModelFile, cache: Cache | undefined, signal: AbortSignal | undefined) {
  const url = new URL(asset.path, base)
  const key = new URL(url)
  key.searchParams.set('sha256', asset.sha256)
  const stored = await cache?.match(key).catch(() => undefined)
  if (stored) return stored
  const bytes = await (await requestModelAsset(url, signal)).arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  if (bytes.byteLength !== asset.bytes || hex !== asset.sha256) throw new Error('Invalid scam model asset')
  const response = new Response(bytes, { headers: { 'Content-Length': String(asset.bytes) } })
  await cache?.put(key, response.clone()).catch(() => {})
  return response
}

class TransformerEncoder {
  private constructor(
    private readonly model: Awaited<ReturnType<typeof AutoModel.from_pretrained>>,
    private readonly tokenizer: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>,
    private readonly heads: SemanticHeads,
  ) {}

  static async load(modelPath: string, tokenizer: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>, heads: SemanticHeads, device: SemanticBackend) {
    const model = await AutoModel.from_pretrained(modelPath, { local_files_only: true, device, dtype: 'q8' })
    return new TransformerEncoder(model, tokenizer, heads)
  }

  async encode(text: string, preferRecent: boolean) {
    const { prefix, maxTokens: messageLimit, callMaxTokens } = this.heads.input
    const maxTokens = preferRecent ? callMaxTokens ?? messageLimit : messageLimit
    if (preferRecent) text = recentSemanticText(text, body => this.tokenizer.encode(prefix + body).length, maxTokens)
    const inputs = this.tokenizer(prefix + text, { truncation: true, max_length: maxTokens })
    let outputs: Record<string, Tensor> | undefined
    let pooled: Tensor | undefined
    let normalized: Tensor | undefined
    try {
      outputs = await this.model(inputs) as Record<string, Tensor>
      if (!outputs.last_hidden_state) throw new Error('Missing embedding output')
      pooled = mean_pooling(outputs.last_hidden_state, inputs.attention_mask)
      const meanWeight = this.heads.meanWeight ?? 1
      if (meanWeight !== 1) {
        const mean = pooled.data as Float32Array
        const first = outputs.last_hidden_state.data as Float32Array
        for (let i = 0; i < mean.length; i++) mean[i] = meanWeight * mean[i]! + (1 - meanWeight) * first[i]!
      }
      normalized = pooled.normalize(2, -1)
      return Float32Array.from(normalized.data as Float32Array)
    } finally {
      normalized?.dispose()
      pooled?.dispose()
      for (const tensor of Object.values(outputs ?? {})) tensor.dispose()
      for (const tensor of Object.values(inputs)) if (tensor instanceof Tensor) tensor.dispose()
    }
  }

  dispose = () => this.model.dispose()
}

export async function loadSemanticModel(options: RuntimeOptions) {
  const { signal } = options
  const base = new URL(options.baseUrl)
  if (base.origin !== location.origin || !base.pathname.endsWith('/') || base.search || base.hash) {
    throw new Error('Invalid scam model URL')
  }
  const wasmPaths = Object.fromEntries(Object.entries(options.wasmPaths).map(([key, url]) => {
    const path = new URL(url, location.origin)
    if (path.origin !== base.origin) throw new Error('Invalid scam runtime URL')
    return [key, path.href]
  })) as RuntimeOptions['wasmPaths']
  const cache = options.cache && typeof caches !== 'undefined'
    ? await caches.open('callguard-scam-model-v1').catch(() => undefined)
    : undefined
  const manifestUrl = new URL('manifest.json', base)
  const { manifest, response } = await loadManifest(manifestUrl, cache, signal)
  const assets = new Map(manifest.files.map(file => [file.path, file]))
  const getAsset = (path: string) => verifiedFile(base, assets.get(path)!, cache, signal)
  const heads = await (await getAsset('heads.json')).json() as SemanticHeads
  if (heads.schemaVersion !== 1 || heads.configHash !== manifest.configHash) throw new Error('Scam model configuration mismatch')
  if (heads.context && (!(heads.context.segments === 2 || heads.context.segments === 3)
    || heads.context.scam?.weights.length !== heads.scam.weights.length || !heads.policy?.aggregator
    || !validCallAggregator(heads.policy.aggregator))) throw new Error('Invalid call model configuration')

  env.allowLocalModels = true
  env.allowRemoteModels = false
  env.localModelPath = '/'
  env.useBrowserCache = false
  env.useFSCache = false
  env.useCustomCache = true
  env.customCache = {
    async match(url: string) {
      const path = new URL(url, base)
      const file = path.href.slice(base.href.length)
      if (!path.href.startsWith(base.href) || !assets.has(file)) return undefined
      return getAsset(file)
    },
    async put() {},
  }
  const wasm = env.backends.onnx?.wasm
  if (wasm) {
    wasm.numThreads = options.wasmThreads
    wasm.proxy = false
    wasm.wasmPaths = wasmPaths
  }

  const tokenizer = await AutoTokenizer.from_pretrained(base.href, { local_files_only: true })
  const open = (backend: SemanticBackend) => TransformerEncoder.load(base.href, tokenizer, heads, backend)
  let backend: SemanticBackend = options.preferGpu ? 'webgpu' : 'wasm'
  let encoder: TransformerEncoder
  try {
    encoder = await open(backend)
  } catch (error) {
    signal?.throwIfAborted()
    if (backend === 'wasm') throw error
    backend = 'wasm'
    encoder = await open(backend)
  }
  if (signal?.aborted) {
    await encoder.dispose()
    signal.throwIfAborted()
  }
  await cache?.put(manifestUrl, response).catch(() => {})

  async function predict(text: string, preferRecent = false, contextual = false): Promise<SemanticPrediction> {
    try {
      return predictSemanticHeads(await encoder.encode(text, preferRecent), heads, contextual)
    } catch (error) {
      if (backend === 'wasm') throw error
      await encoder.dispose()
      backend = 'wasm'
      encoder = await open(backend)
      return predictSemanticHeads(await encoder.encode(text, preferRecent), heads, contextual)
    }
  }
  return {
    get backend() { return backend },
    predict: (text: string, preferRecent = false) => predict(text, preferRecent),
    predictCall: (segments: readonly string[]) => predict(semanticCallText(segments, heads.context?.segments ?? 1), true, true),
    async dispose() { await encoder.dispose() },
  }
}
