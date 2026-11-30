import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { scoreTranscript } from '../src/detect/score.ts'
import { predictSemanticHeads } from '../src/detect/semantic-heads.ts'

const bundle = fileURLToPath(new URL('../public/scam-model/', import.meta.url))
const graph = 'onnx/model_quantized.onnx'

async function load() {
  const manifest = JSON.parse(await readFile(resolve(bundle, 'manifest.json'), 'utf8'))
  const files = ['config.json', 'tokenizer.json', 'tokenizer_config.json', graph, 'heads.json']
  const assets = new Map(await Promise.all(files.map(async name => {
    const file = manifest.files.find(entry => entry.path === name)
    const bytes = await readFile(resolve(bundle, name))
    if (!file || file.bytes !== bytes.length || file.sha256 !== createHash('sha256').update(bytes).digest('hex')) {
      throw new Error('Invalid staged model asset ' + name)
    }
    return [name, bytes]
  })))
  const heads = JSON.parse(assets.get('heads.json').toString('utf8'))
  if (manifest.schemaVersion !== 1 || heads.configHash !== manifest.configHash) throw new Error('Staged model configuration mismatch')
  const [{ AutoTokenizer, env }, ort] = await Promise.all([import('@huggingface/transformers'), import('onnxruntime-web/wasm')])
  env.allowRemoteModels = false
  env.useFSCache = false
  const tokenizer = await AutoTokenizer.from_pretrained(bundle, { local_files_only: true })
  ort.env.wasm.numThreads = 1
  const session = await ort.InferenceSession.create(assets.get(graph), { executionProviders: ['wasm'] })
  return {
    async predict(text) {
      const inputs = tokenizer(heads.input.prefix + text, { truncation: true, max_length: heads.input.maxTokens })
      const feeds = Object.fromEntries(session.inputNames.map(name => {
        const input = inputs[name]
        if (input) return [name, new ort.Tensor('int64', input.data, input.dims)]
        if (name === 'token_type_ids') return [name, new ort.Tensor('int64',
          new BigInt64Array(inputs.input_ids.data.length), inputs.input_ids.dims)]
        throw new Error('Missing model input ' + name)
      }))
      const output = (await session.run(feeds)).last_hidden_state
      const [, length, width] = output.dims
      const pooled = new Float32Array(width)
      const meanWeight = heads.meanWeight ?? 1
      for (let i = 0; i < width; i++) {
        let sum = 0
        for (let j = 0; j < length; j++) sum += output.data[j * width + i]
        pooled[i] = meanWeight * Math.fround(sum / length) + (1 - meanWeight) * output.data[i]
      }
      const norm = Math.sqrt(pooled.reduce((total, value) => total + value * value, 0))
      return predictSemanticHeads(pooled.map(value => value / norm), heads)
    },
    release: () => session.release(),
  }
}

export async function scoreTexts(input, output) {
  if (resolve(input) === resolve(output)) throw new Error('Input and output paths must differ')
  const rows = (await readFile(input, 'utf8')).split(/\r?\n/u).filter(line => line.trim()).map((line, index) => {
    let row
    try { row = JSON.parse(line) } catch { throw new Error(`Invalid JSON on row ${index + 1}`) }
    if (typeof row?.id !== 'string' || typeof row.text !== 'string') throw new Error(`Expected string id and text on row ${index + 1}`)
    return row
  })
  const model = await load()
  try {
    const results = []
    for (const { id, text } of rows) {
      const predicted = await model.predict(text)
      const ruleRisk = scoreTranscript(text)
      const combined = scoreTranscript(text, predicted)
      results.push({ id, ruleIds: ruleRisk.rules.map(rule => rule.id), ruleScore: ruleRisk.score,
        modelProbability: predicted.probability, categories: predicted.categories, score: combined.score, level: combined.level })
    }
    await writeFile(output, JSON.stringify(results, null, 2) + '\n', { flag: 'wx' })
  } finally {
    await model.release()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ options: { in: { type: 'string' }, out: { type: 'string' } } })
  if (!values.in || !values.out) throw new Error('Usage: node --experimental-strip-types scripts/score-texts.mjs --in input.jsonl --out output.json')
  await scoreTexts(values.in, values.out)
}
