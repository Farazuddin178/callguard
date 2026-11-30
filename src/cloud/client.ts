import { cloudExcerpt, CLOUD_TIMEOUT, type CloudLanguage } from './privacy'
import { parseCloudAnswer } from './response'

export async function askCloud(text: string, lang: CloudLanguage, session: AbortSignal, send = fetch) {
  const excerpt = cloudExcerpt(text)
  if (!excerpt || session.aborted) return
  try {
    const response = await send('/api/ask-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CallGuard-App': 'web' },
      body: JSON.stringify({ text: excerpt, lang }),
      signal: AbortSignal.any([session, AbortSignal.timeout(CLOUD_TIMEOUT)]),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
    })
    if (response.ok) return parseCloudAnswer(await response.json())
  } catch {
    // The local decision stays available.
  }
}
