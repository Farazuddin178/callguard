import { expect, test } from '@playwright/test'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import type { SemanticRequest, SemanticResponse } from '../../src/detect/semantic-protocol'

type PredictionResult = Extract<SemanticResponse, { type: 'result' }>
type Fixture = {
  schemaVersion: 1
  configHash: string
  headsSha256: string
  modelSha256: string
  cases: ({ text: string; recent: boolean } & Pick<PredictionResult['prediction'], 'probability' | 'categories'>)[]
}

test('the exported scam encoder matches Python and reports local inference time', async ({ page, context }) => {
  test.skip(process.env.CALLGUARD_STAGE13_BROWSER !== '1', 'requires the Stage 13 training exports')
  test.setTimeout(120_000)
  const dist = new URL('../../.npm-cache/playwright-dist/', import.meta.url)
  const candidate = resolve(process.env.CALLGUARD_STAGE13_BUNDLE ?? '.stage13-work/candidates/e5-small')
  const fixture = JSON.parse(readFileSync(resolve(candidate, 'parity.json'), 'utf8')) as Fixture
  const bundle: { configHash: string; totalBytes: number; files: { path: string; sha256: string }[] } =
    JSON.parse(readFileSync(resolve(candidate, 'manifest.json'), 'utf8'))
  expect(fixture.configHash).toBe(bundle.configHash)
  expect(fixture.cases.length).toBeGreaterThan(0)
  const files = ['config.json', 'heads.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']
  for (const path of files) {
    const hash = createHash('sha256').update(readFileSync(resolve(candidate, path))).digest('hex')
    expect(hash).toBe(bundle.files.find(file => file.path === path)?.sha256)
    if (path === 'heads.json') expect(hash).toBe(fixture.headsSha256)
    if (path.endsWith('.onnx')) expect(hash).toBe(fixture.modelSha256)
  }
  const modelPath = '**/scam-model/**'
  await context.route(modelPath, async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/scam-model\//, '')
    if (!files.includes(path) && path !== 'manifest.json') return route.abort()
    await route.fulfill({ path: resolve(candidate, path) })
  })

  const assets = readdirSync(new URL('assets/', dist))
  function asset(pattern: RegExp) {
    const filename = assets.find(name => pattern.test(name))
    if (!filename) throw new Error('Expected a local browser runtime asset')
    return `/assets/${filename}`
  }
  const workerUrl = asset(/^semantic\.worker-.*\.js$/)
  const wasmPaths = { wasm: asset(/^ort-wasm-.*\.wasm$/), mjs: asset(/^ort-wasm-.*\.mjs$/) + '?isolation=1' }
  const useWorker = (preferGpu: boolean, samples: Pick<Fixture['cases'][number], 'text' | 'recent'>[]) => page.evaluate(async ({ workerUrl, wasmPaths, preferGpu, samples }) => {
    const worker = new Worker(workerUrl, { type: 'module' })
    function send(request: SemanticRequest): Promise<SemanticResponse> {
      return new Promise((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<SemanticResponse>) => {
          if (event.data.type === 'error') reject(new Error('The local encoder reported an error'))
          else resolve(event.data)
        }
        worker.onerror = () => reject(new Error('The encoder worker did not start'))
        worker.postMessage(request)
      })
    }
    try {
      const ready = await send({ type: 'load', preferGpu, wasmPaths })
      if (ready.type !== 'ready') throw new Error('Expected the encoder worker to be ready')
      const results = []
      for (const { text, recent } of samples) {
        const result = await send({ type: 'predict', text, preferRecent: recent })
        if (result.type !== 'result') throw new Error('Expected an encoder result')
        results.push(result)
      }
      return results
    } finally {
      worker.terminate()
    }
  }, { workerUrl, wasmPaths, preferGpu, samples })

  const kinds = new Set<string>()
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/scam-model/')) {
      kinds.add(`${request.method()} ${!!request.postData()}`)
    }
  })
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const maximum = []
  for (const preferGpu of [false, true]) {
    const results = await useWorker(preferGpu, fixture.cases.map(({ text, recent }) => ({ text, recent })))
    let maxDelta = 0
    for (const [index, { prediction, timing }] of results.entries()) {
      const row = fixture.cases[index]!
      maxDelta = Math.max(maxDelta, Math.abs(prediction.probability - row.probability))
      expect(prediction.categories.map(({ id }) => id)).toEqual(row.categories.map(({ id }) => id))
      prediction.categories.forEach(({ probability }, index) => {
        maxDelta = Math.max(maxDelta, Math.abs(probability - row.categories[index]!.probability))
      })
      expect(timing.inferenceMs).toBeGreaterThanOrEqual(0)
    }
    const samples = results.slice(1).map(({ timing }) => timing.inferenceMs).sort((a, b) => a - b)
    const percentile = (p: number) => samples[Math.max(0, Math.ceil(samples.length * p) - 1)]?.toFixed(1)
    maximum.push(maxDelta)
    console.log(`Stage 13 browser ${results[0]?.timing.backend}: ${bundle.totalBytes} bytes, ${samples.length} warm windows, inference p50 ${percentile(0.5)} ms, p95 ${percentile(0.95)} ms, max probability delta ${maxDelta}`)
  }
  expect([...kinds]).toEqual(['GET false'])

  await context.unroute(modelPath)
  await context.setOffline(true)
  const { text, recent } = fixture.cases[0]!
  const [offline] = await useWorker(false, [{ text, recent }])
  const offlinePassed = Math.abs(offline!.prediction.probability - fixture.cases[0]!.probability) <= 0.01
  writeFileSync(resolve(candidate, 'parity-result.json'), JSON.stringify({
    headsSha256: fixture.headsSha256, modelSha256: fixture.modelSha256,
    maxWasmDelta: maximum[0], maxPreferGpuDelta: maximum[1], offlinePassed,
  }) + '\n')
  expect(maximum[0]).toBeLessThanOrEqual(0.01)
  expect(offlinePassed).toBe(true)
})
