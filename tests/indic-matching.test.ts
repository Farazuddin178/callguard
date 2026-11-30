import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { indicPhoneticKey, indicSoundWord, matchIndicPattern, normalizeIndicToken } from '../src/detect/indic-matching'
import { predictScamProbability } from '../src/detect/model'
import { detectRules } from '../src/detect/rules'
import { scoreTranscript } from '../src/detect/score'

it('normalizes nasal spellings, vowel length and final halant on comparison keys', () => {
  expect(normalizeIndicToken('बन्द')).toBe('बंद')
  expect(normalizeIndicToken('नम्बर')).toBe('नंबर')
  expect(normalizeIndicToken('साँस')).toBe('सांस')
  expect(normalizeIndicToken('सिम्')).toBe('सिम')
})

function match(pattern: string[], heard: string[]) {
  return matchIndicPattern(pattern, pattern.map(word => indicSoundWord(word.replace(/\*$/u, ''))),
    heard, heard.map(indicSoundWord), 0, true)
}

it('permits edits by akshara count after folding and protects short words', () => {
  expect(match(['बरामद'], ['बरानत'])).toBe(1)
  expect(match(['बरामद'], ['नरानत'])).toBeUndefined()
  expect(match(['असाधारणतया'], ['अनाधारणमया'])).toBe(1)
  expect(match(['असाधारणतया'], ['अनाधालणमया'])).toBeUndefined()
  expect(match(['सिम'], ['सिंप'])).toBeUndefined()
})

it('allows an edit on a joined boundary in either direction', () => {
  expect(match(['सत्यापन'], ['सत्या', 'पर'])).toBe(2)
  expect(match(['कर', 'दिया', 'जाएगा'], ['कदीया', 'जाएगा'])).toBe(2)
})

it('folds consonants, vowel length and diacritics in Devanagari', () => {
  expect(indicPhoneticKey('बरामद')).toBe(indicPhoneticKey('परामत'))
  expect(indicPhoneticKey('गूँजती')).toBe(indicPhoneticKey('कुंचति'))
  expect(indicPhoneticKey('फ़ोन')).toBe(indicPhoneticKey('फोन'))
  expect(indicPhoneticKey('parcel')).toBeUndefined()
})

it.each([
  ['आज आपका सिम् बन्द कर दिया जाएगा।', 'service-shutoff'],
  ['आपके नाम का पासल रोका है। उसमें दर्स बरामद हुए हैं।', 'illegal-parcel-claim'],
  ['आपके नाम का पैकेट रोका है। उसमें ड्रग्ज़ बरामत हुए।', 'illegal-parcel-claim'],
  ['आपकेनाम का पार सल रोका है। उसमें ठ्रक्स परामत हुए हैं।', 'illegal-parcel-claim'],
])('scores an actionable variant in %s', (text, id) => {
  expect(scoreTranscript(text).level).toBe('scam-likely')
  expect(detectRules(text).map(hit => hit.id)).toContain(id)
})

it.each([
  'कल से मेरा सिम् बन्द है। दुकान से नया सिम लूँगा।',
  'आपके नाम का पासल है। उसमें दरग बरामद हुए।',
  'आपके नाम का पासल आया। उसमें दर्स मिला।',
])('keeps a Hindi near miss below red in %s', text => {
  expect(scoreTranscript(text, predictScamProbability(text)).level).not.toBe('scam-likely')
})

it.each([
  'आपकेनाम का पार सल गेट पर है। खबरों में ठ्रक्स परामत हुए हैं।',
  'आपकेनाम का पार सल आया है। उसमें नशीले पदार्थ नहीं मिले।',
  'पिता जी मेस पर भीज्ली कबिल रखा है। रविबार को रसीद देख कर भर देंगे।',
  'मेरे मुबायल की जानकारे वहाँ लिखी है। आज दुकान जाकर ठीक कर दूँगा।',
])('keeps a genuine call with phonetic variants Safe in %s', text => {
  expect(scoreTranscript(text, predictScamProbability(text)).level).toBe('safe')
})

it('highlights both sides of a moved boundary and applies the key to legal threats', () => {
  const text = '📞 आपकेनाम का पार सल रोका है। उसमें ठ्रक्स परामत हुए हैं। आपके खिलाफ मामला दर ज कर दिया है।'
  expect(scoreTranscript(text, predictScamProbability(text)).level).toBe('scam-likely')
  const hits = detectRules(text, true)
  const parcel = hits.find(hit => hit.id === 'illegal-parcel-claim')
  expect(parcel?.spans?.map(span => text.slice(span.start, span.end))).toEqual(['आपकेनाम', 'पार सल', 'ठ्रक्स', 'परामत'])
  expect(hits.find(hit => hit.id === 'legal-threat')?.spans?.map(span => text.slice(span.start, span.end))).toContain('दर ज')
})

it('highlights the original tokens when canonicalization changes their lengths', () => {
  const text = '📞 आज आपका सिम् बन्द कर दिया जाएगा।'
  const service = detectRules(text, true).find(hit => hit.id === 'service-shutoff')
  expect(service?.spans?.map(span => text.slice(span.start, span.end))).toEqual(['सिम्', 'बन्द'])
})

it.each(['test', 'train'])('raises no red alerts for safe scripts in the %s corpus', corpus => {
  const file = readFileSync(new URL(`../data/${corpus}.jsonl`, import.meta.url), 'utf8')
  const rows = file.trim().split(/\r?\n/).map(line => JSON.parse(line)) as {
    id: string; label: 'scam' | 'safe'; text: string
  }[]
  const alarms = rows.filter(row => row.label === 'safe'
    && scoreTranscript(row.text, predictScamProbability(row.text)).level === 'scam-likely')
  expect(alarms.map(row => row.id)).toEqual([])
})
