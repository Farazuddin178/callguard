import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { createAskHandler } from '../api/ask-ai'
import { askCloud } from '../src/cloud/client'
import { askOpenAI } from '../scripts/cloud-openai'
import { CloudPolicy } from '../src/cloud/policy'
import { cloudExcerpt, redactCallText } from '../src/cloud/privacy'
import { GuardSession } from '../src/session/guard-session'
import type { SpeechCallbacks, SpeechSource } from '../src/speech/types'

const answer = {
  verdict: 'scam', confidence: 0.94, categories: ['credentials'],
  reason_en: 'the caller asked for an OTP', reason_hi: 'कॉलर ने ओटीपी माँगा',
  advice_en: 'Hang up.', advice_hi: 'फ़ोन काट दें।',
} as const

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  ['Email person+test@example.com, UPI test@bank, card 1111-2222 3333-4444',
    'Email [email], UPI [upi], card [number]'],
  ['ओटीपी १२-३, आधार १२३४ ५६७८ ९०१२ और पैन ABCDE१२३४F',
    'ओटीपी [number], आधार [number] और पैन [number]'],
  ['PAN abcde 1234 f, apna 1–२-3 bhejo. https://www.example.org/account/private?pin=543#extra',
    'PAN [number], apna [number] bhejo. [link: www.example.org]'],
  ['ईमेल डाक@उदाहरण.भारत और यूपीआई खाता@बैंक; portal.example.org/a?x=7',
    'ईमेल [email] और यूपीआई [upi]; [link: portal.example.org]'],
  ["Visit //example.org/customer's-page?secret=value", 'Visit [link: example.org]'],
  ['Pay at upi://pay?pa=name@bank&pn=Private or write mailto:person@example.org?subject=private',
    'Pay at [link: pay] or write [link]'],
])('redacts English, Hindi and Hinglish before transport (%#)', (input, expected) => {
  expect(redactCallText(input)).toBe(expected)
  expect(redactCallText(expected)).toBe(expected)
})

it('caps the redacted suffix without leaving an identifier fragment', () => {
  const text = cloudExcerpt('x '.repeat(1200) + '123-45')
  expect(text.length).toBeLessThanOrEqual(2000)
  expect(text.endsWith('[number]')).toBe(true)
})

const spokenNumberFixtures = readFileSync(new URL('./fixtures/cloud-spoken-numbers.tsv', import.meta.url), 'utf8')
  .trimEnd().split(/\r?\n/).map(row => row.split('\t') as [string, string])

it.each(spokenNumberFixtures)('redacts spoken numbers with Android parity (%s)', (input, expected) => {
  expect(redactCallText(input)).toBe(expected)
  expect(redactCallText(expected)).toBe(expected)
})

it('redacts a long dictated run as one value', () => {
  expect(redactCallText('one '.repeat(4000) + 'two')).toBe('[number]')
})

it('requires two recent Careful finals and shares freshness, cooldown and quota with manual requests', () => {
  const policy = new CloudPolicy()
  policy.record(0, 'careful')
  policy.record(0, 'careful')
  expect(policy.take(0, 1, 'careful', false)).toBe(false)
  policy.record(1000, 'careful')
  expect(policy.take(1000, 2, 'scam-likely', false)).toBe(false)
  expect(policy.take(1000, 2, 'careful', false)).toBe(true)
  expect(policy.take(2000, 3, 'careful', true)).toBe(false)
  expect(policy.take(31_000, 2, 'careful', true)).toBe(false)
  for (let i = 1; i < 5; i++) expect(policy.take(1000 + i * 30_000, 2 + i, 'safe', true)).toBe(true)
  expect(policy.take(151_000, 7, 'safe', true)).toBe(false)
  const expired = new CloudPolicy()
  expired.record(0, 'careful')
  expired.record(60_001, 'careful')
  expect(expired.take(60_001, 2, 'careful', false)).toBe(false)
})

const endpoint = 'https://app.example/api/ask-ai'
function request(body: object, headers: Record<string, string> = {}, method = 'POST') {
  return new Request(endpoint, {
    method, headers: {
      Origin: 'https://app.example', 'X-CallGuard-App': 'web', 'Content-Type': 'application/json',
      ...headers,
    }, body: method === 'GET' ? undefined : JSON.stringify(body),
  })
}
const valid = { text: 'Please share the OTP [number]', lang: 'en' }

function startGuard(cloud: 'en' | undefined) {
  let callbacks: SpeechCallbacks | undefined
  const source: SpeechSource = { start: value => { callbacks = value }, stop: () => {} }
  const session = new GuardSession()
  session.start(source, undefined, cloud)
  callbacks?.onMicrophone(true)
  callbacks?.onReady()
  return { session, final: (text: string) => callbacks?.onFinal(text) }
}

it('ignores a late cloud answer after Stop and requires consent in the next session', async () => {
  let finish: (response: Response) => void = () => {}
  const send = vi.fn<typeof fetch>().mockImplementation(() => new Promise(resolve => { finish = resolve }))
  vi.stubGlobal('fetch', send)
  const { session, final } = startGuard('en')
  try {
    final('Your KYC has expired.')
    final('Your account will be blocked today.')
    expect(send).toHaveBeenCalledOnce()
    expect(session.getSnapshot().cloudPending).toBe(true)
    const signal = send.mock.calls[0]?.[1]?.signal
    session.stop()
    expect(signal?.aborted).toBe(true)
    finish(Response.json(answer))
    await vi.waitFor(() => expect(session.getSnapshot().cloudAnswer).toBeUndefined())
  } finally {
    session.stop()
  }
  const off = startGuard(undefined)
  try {
    off.final('Your KYC has expired.')
    off.final('Your account will be blocked today.')
    off.session.ask()
    expect(send).toHaveBeenCalledOnce()
  } finally {
    off.session.stop()
  }
})

it.each([
  ['genuine', 0.95, 'careful'],
  ['unsure', 0.95, 'careful'],
  ['scam', 0.84, 'careful'],
  ['scam', 0.85, 'scam-likely'],
] as const)('keeps Careful unless a scam verdict meets the confidence threshold (%#)', async (verdict, confidence, level) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...answer, verdict, confidence })))
  const { session, final } = startGuard('en')
  try {
    final('Your KYC has expired.')
    final('Your account will be blocked today.')
    await vi.waitFor(() => expect(session.getSnapshot().cloudAnswer?.verdict).toBe(verdict))
    expect(session.getSnapshot().risk.level).toBe(level)
    final('You are under digital arrest.')
    expect(session.getSnapshot().risk.level).toBe('scam-likely')
  } finally {
    session.stop()
  }
})

it('rejects wrong origins, methods, media types, extra fields, limits and unredacted input', async () => {
  const ask = vi.fn<typeof askOpenAI>()
  const handler = createAskHandler({ ask, allow: () => true, env: { OPENAI_API_KEY: 'test-key' } })
  expect((await handler(request(valid, {}, 'GET'))).status).toBe(405)
  expect((await handler(request(valid, { Origin: 'https://elsewhere.example' }))).status).toBe(403)
  expect((await handler(request(valid, { 'Content-Type': 'text/plain' }))).status).toBe(415)
  expect((await handler(request({ ...valid, extra: true }))).status).toBe(400)
  expect((await handler(request({ ...valid, text: 'a'.repeat(2001) }))).status).toBe(413)
  expect((await handler(request({ ...valid, text: 'a'.repeat(17_000) }))).status).toBe(400)
  expect((await handler(request({ ...valid, text: 'OTP १२३' }))).status).toBe(400)
  expect((await createAskHandler({ env: {} })(request(valid))).status).toBe(503)
  expect(ask).not.toHaveBeenCalled()
})

it('rejects spoken identifiers at the proxy and accepts their redacted form', async () => {
  const ask = vi.fn<typeof askOpenAI>().mockResolvedValue({
    answer: { ...answer, categories: [...answer.categories] }, tokens: 0,
  })
  const handler = createAskHandler({ ask, allow: () => true, env: { OPENAI_API_KEY: 'test-key' } })
  const text = 'OTP four five six, then डबल पाँच and char paanch chhe'
  expect((await handler(request({ text, lang: 'hi' }))).status).toBe(400)
  expect(ask).not.toHaveBeenCalled()
  expect((await handler(request({ text: cloudExcerpt(text), lang: 'hi' }))).status).toBe(200)
  expect(ask.mock.calls[0]?.[2]).toBe('OTP [number], then [number]')
})

it('enforces the IP quota and burst limit', async () => {
  const ask = vi.fn<typeof askOpenAI>()
  const handler = createAskHandler({ ask, env: { OPENAI_API_KEY: 'test-key' } })
  let now = 100_000
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  const call = (ip: string) => handler(request(valid, { 'x-vercel-forwarded-for': ip }))
  expect((await call('192.0.2.1')).status).toBe(502)
  expect((await call('192.0.2.1')).status).toBe(429)
  expect((await call('192.0.2.2')).status).toBe(502)
  for (let i = 1; i < 6; i++) {
    now += 2000
    expect((await call('192.0.2.1')).status).toBe(502)
  }
  now += 2000
  expect((await call('192.0.2.1')).status).toBe(429)
  now += 60_000
  expect((await call('192.0.2.1')).status).toBe(502)
})

it('sends the strict Responses request, rejects invalid output and emits no body logs', async () => {
  const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'info')]
  const send = vi.fn<typeof fetch>()
  const providerResponse = (payload: unknown) => Response.json({
    status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(payload) }] }],
  })
  send.mockResolvedValueOnce(providerResponse(answer))
    .mockResolvedValueOnce(providerResponse({ ...answer, confidence: 2 }))
    .mockResolvedValueOnce(providerResponse({ ...answer, reason_en: 'Email person@example.com' }))
  const handler = createAskHandler({
    ask: (key, model, text, lang, signal) => askOpenAI(key, model, text, lang, signal, send),
    allow: () => true, env: { OPENAI_API_KEY: 'test-key' },
  })
  const response = await handler(request(valid))
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toEqual(answer)
  const outbound = JSON.parse(String(send.mock.calls[0]?.[1]?.body))
  expect(outbound).toMatchObject({ store: false, model: 'gpt-5.4-mini', text: { format: { strict: true } } })
  expect(JSON.parse(outbound.input)).toEqual(valid)
  expect((await handler(request(valid))).status).toBe(502)
  expect((await handler(request(valid))).status).toBe(502)
  expect(logs.every(log => log.mock.calls.length === 0)).toBe(true)
})

it('checks client response, cancellation and silent errors', async () => {
  const controller = new AbortController()
  const send = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(answer))
    .mockResolvedValueOnce(Response.json({ ...answer, verdict: 'unknown' }))
    .mockRejectedValueOnce(new Error('offline'))
  expect(await askCloud('Please share the OTP १२३', 'hi', controller.signal, send)).toEqual(answer)
  expect(send.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', cache: 'no-store', credentials: 'omit' })
  expect(JSON.parse(String(send.mock.calls[0]?.[1]?.body))).toEqual({ text: valid.text, lang: 'hi' })
  const signal = send.mock.calls[0]?.[1]?.signal
  expect(await askCloud(valid.text, 'hi', controller.signal, send)).toBeUndefined()
  expect(await askCloud(valid.text, 'hi', controller.signal, send)).toBeUndefined()
  controller.abort()
  expect(signal?.aborted).toBe(true)
  expect(send).toHaveBeenCalledTimes(3)
  expect(await askCloud(valid.text, 'hi', controller.signal, send)).toBeUndefined()
})
