import { createHmac, randomBytes } from 'node:crypto'
import { askOpenAI, DEFAULT_CLOUD_MODEL } from '../scripts/cloud-openai.js'
import { CLOUD_TEXT_LIMIT, CLOUD_TIMEOUT, redactCallText } from '../src/cloud/privacy.js'

const BODY_LIMIT = 16_384
const RATE_WINDOW = 60_000
const salt = randomBytes(32)
const buckets = new Map<string, { start: number; last: number; count: number }>()

function rateAllowed(request: Request) {
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const key = createHmac('sha256', salt).update(ip).digest('hex')
  const now = Date.now()
  for (const [id, bucket] of buckets) if (now - bucket.start >= RATE_WINDOW) buckets.delete(id)
  const entry = buckets.get(key)
  if (entry && (entry.count >= 6 || now - entry.last < 2000)) return false
  if (!entry && buckets.size >= 4096) return false
  buckets.set(key, { start: entry?.start ?? now, last: now, count: (entry?.count ?? 0) + 1 })
  return true
}

function fromApp(request: Request) {
  const app = request.headers.get('x-callguard-app')
  const origin = request.headers.get('origin')
  const fetchSite = request.headers.get('sec-fetch-site')
  if (app === 'web') return origin === new URL(request.url).origin && (!fetchSite || fetchSite === 'same-origin')
  return app === 'android' && origin === null && fetchSite === null
}

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return JSON.parse(text + decoder.decode())
      size += value.byteLength
      if (size > BODY_LIMIT) {
        await reader.cancel()
        return
      }
      text += decoder.decode(value, { stream: true })
    }
  } catch {
    return
  } finally {
    reader.releaseLock()
  }
}

export function createAskHandler({ ask = askOpenAI, allow = rateAllowed, env = process.env } = {}) {
  return async function handle(request: Request) {
    const reply = (status: number, body: object = {}) => Response.json(body, {
      status, headers: { 'Cache-Control': 'no-store', ...(status === 405 ? { Allow: 'POST' } : {}) },
    })
    if (request.method !== 'POST') return reply(405)
    if (!fromApp(request)) return reply(403)
    if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return reply(415)
    if (Number(request.headers.get('content-length')) > BODY_LIMIT) return reply(413)
    const key = env.OPENAI_API_KEY?.trim()
    if (!key) return reply(503)
    if (!allow(request)) return reply(429)
    const body = await readBody(request)
    if (!body || typeof body !== 'object' || Object.keys(body).length !== 2 || !('text' in body) || !('lang' in body)) return reply(400)
    const { text, lang } = body
    if (typeof text !== 'string' || !text.trim() || (lang !== 'en' && lang !== 'hi')) return reply(400)
    if (text.length > CLOUD_TEXT_LIMIT) return reply(413)
    if (redactCallText(text) !== text) return reply(400)
    try {
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(CLOUD_TIMEOUT - 500)])
      const result = await ask(key, env.OPENAI_MODEL?.trim() || DEFAULT_CLOUD_MODEL, text, lang, signal)
      return result ? reply(200, result.answer) : reply(502)
    } catch {
      return reply(502)
    }
  }
}

export default { fetch: createAskHandler() }
