import { redactCallText } from './privacy.js'

const verdicts = ['scam', 'unsure', 'genuine'] as const
const phrases = ['reason_en', 'reason_hi', 'advice_en', 'advice_hi'] as const

export type CloudAnswer = {
  verdict: typeof verdicts[number]
  confidence: number
  categories: string[]
} & Record<typeof phrases[number], string>

export const cloudSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'confidence', 'categories', ...phrases],
  properties: {
    verdict: { type: 'string', enum: verdicts },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    categories: { type: 'array', items: { type: 'string' }, maxItems: 10 },
    ...Object.fromEntries(phrases.map(key => [key, { type: 'string', minLength: 1, maxLength: 180 }])),
  },
}

export function parseCloudAnswer(input: unknown): CloudAnswer | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const value = input as Record<string, unknown>
  if (Object.keys(value).length !== cloudSchema.required.length ||
    !verdicts.some(verdict => verdict === value.verdict) ||
    typeof value.confidence !== 'number' || !Number.isFinite(value.confidence) ||
    value.confidence < 0 || value.confidence > 1 ||
    !Array.isArray(value.categories) || value.categories.length > 10 ||
    !value.categories.every(category => typeof category === 'string' && category.length <= 60)) return
  for (const key of phrases) {
    const phrase = value[key]
    if (typeof phrase !== 'string' || !phrase.trim() || phrase.length > 180) return
  }
  if (Object.values(value).flat().some(item => typeof item === 'string' && redactCallText(item) !== item)) return
  return value as CloudAnswer
}
