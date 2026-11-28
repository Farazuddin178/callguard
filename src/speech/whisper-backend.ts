import type { SpeechLanguage, SpeechMetrics } from './types'

type BrowserCapabilities = { userAgentData?: { mobile: boolean }; gpu?: unknown }

export function prefersWebGpu(browser: BrowserCapabilities = navigator as Navigator & BrowserCapabilities,
  coarsePointer = () => matchMedia('(pointer: coarse)').matches,
) {
  return 'gpu' in browser && !(browser.userAgentData?.mobile ?? coarsePointer())
}

export function wasmThreadCount(isolated: boolean, cores: number) {
  return isolated ? Math.max(1, Math.min(4, cores - 1)) : 1
}

const commonCharacters = /^[\p{Script_Extensions=Latin}\p{Decimal_Number}\p{Punctuation}\s]$/u
const indicScripts = {
  hi: /^[\p{Script_Extensions=Devanagari}\u200c\u200d]$/u,
  te: /^[\p{Script_Extensions=Telugu}\u200c\u200d]$/u,
}

export function hasUnexpectedScript(text: string, language: SpeechLanguage) {
  for (const character of text.normalize('NFC')) {
    if (commonCharacters.test(character) || (language !== 'en' && indicScripts[language].test(character))) continue
    return true
  }
  return false
}

export function realTimeFactor({ audioSeconds, transcriptionMs }: SpeechMetrics) {
  if (!audioSeconds || transcriptionMs === undefined) return undefined
  return transcriptionMs / (1000 * audioSeconds)
}

export function shouldRetryOnWasm(text: string, language: SpeechLanguage, metrics: SpeechMetrics) {
  return metrics.backend === 'webgpu' && ((realTimeFactor(metrics) ?? 0) > 3 || hasUnexpectedScript(text, language))
}
