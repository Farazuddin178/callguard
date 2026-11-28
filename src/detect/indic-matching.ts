const devanagari = /^[\u0900-\u097f]+$/u
const telugu = /^[\u0c00-\u0c7f]+$/u
const nasalClusters = /ङ्(?=[क-घ])|ञ्(?=[च-झ])|ण्(?=[ट-ढ])|न्(?=[त-ध])|म्(?=[प-भ])/gu
const hindiVowelLengths: Record<string, string> = { 'ई': 'इ', 'ऊ': 'उ', 'ी': 'ि', 'ू': 'ु' }
const teluguNasalClusters = /ఙ్(?=[క-ఘ])|ఞ్(?=[చ-ఝ])|ణ్(?=[ట-ఢ])|న్(?=[త-ధ])|మ్(?=[ప-భ])/gu

function soundGroups(groups: readonly string[]) {
  const sounds = new Map<string, string>()
  for (const group of groups) {
    for (const sound of group) sounds.set(sound, group.charAt(0))
  }
  return sounds
}

const hindiSounds = soundGroups([
  'कखगघ', 'चछजझ', 'टठडढ', 'तथदध', 'पफबभ', 'अआ', 'इई', 'उऊ', 'िी', 'ुू', 'ेै', 'ोौ',
])
const teluguSounds = soundGroups([
  'కఖగఘ', 'చఛజఝ', 'టఠడఢ', 'తథదధ', 'పఫబభ', 'అఆ', 'ఇఈ', 'ఉఊ', 'ఎఏ', 'ఒఓ', 'ిీ', 'ుూ', 'ెే', 'ొో',
])

export function normalizeIndicToken(word: string): string {
  return word.replace(nasalClusters, 'ं').replaceAll('ँ', 'ं').replace(/्(?=\*?$)/u, '')
}

export function indicPhoneticKey(word: string): string | undefined {
  const text = word.normalize('NFD').replace(/[\u200c\u200d]/gu, '')
  const hindi = devanagari.test(text)
  if (!hindi && !telugu.test(text)) return undefined
  const sounds = hindi ? hindiSounds : teluguSounds
  const units = hindi
    ? normalizeIndicToken(text).replace(/[़्ँंा]/gu, '')
    : text.replace(teluguNasalClusters, 'ం').replace(/[\u0c00-\u0c02\u0c04\u0c3c\u0c3e\u0c4d]/gu, '')
  return Array.from(units, unit => sounds.get(unit) ?? unit).join('') || undefined
}

type PhoneticKeys = readonly (string | undefined)[]

export function matchIndicPattern(pattern: readonly string[], expectedKeys: PhoneticKeys,
  transcript: readonly string[], heardKeys: PhoneticKeys, start: number,
): number | undefined {
  function walk(word: number, token: number, joined: boolean): number | undefined {
    const expected = pattern[word]
    if (expected === undefined) return token
    const heard = transcript[token]
    if (heard === undefined) return undefined
    const stem = expected.endsWith('*')
    const key = expectedKeys[word]
    const heardKey = heardKeys[token]
    const matches = (a: string, b: string, prefix: boolean) => a === b || (prefix && b.startsWith(a))

    if (matches(stem ? expected.slice(0, -1) : expected, heard, stem)
      || (key && key.length >= 3 && heardKey && matches(key, heardKey, stem))) {
      const end = walk(word + 1, token + 1, joined)
      if (end !== undefined) return end
    }
    if (joined || !key || !heardKey) return undefined

    // Permit one split or merge of up to three words within a cue.
    let split = heardKey
    let merged = key
    for (let extra = 1; extra <= 2; extra++) {
      const nextHeard = heardKeys[token + extra]
      split = split && nextHeard ? split + nextHeard : ''
      if (key.length >= 3 && split && matches(key, split, stem)) {
        const end = walk(word + 1, token + extra + 1, true)
        if (end !== undefined) return end
      }

      const nextPattern = pattern[word + extra]
      const nextKey = expectedKeys[word + extra]
      const previousIsStem = pattern[word + extra - 1]?.endsWith('*')
      merged = merged && nextKey && !previousIsStem ? merged + nextKey : ''
      if (merged.length >= 3 && matches(merged, heardKey, nextPattern?.endsWith('*') ?? false)) {
        const end = walk(word + extra + 1, token + 1, true)
        if (end !== undefined) return end
      }
    }
    return undefined
  }
  return walk(0, start, false)
}

export function indicComparisonKey(word: string): string | undefined {
  if (word.length < 5) return undefined
  if (devanagari.test(word)) return word.replace(/[ईऊ]|ी|ू/gu, letter => hindiVowelLengths[letter]!)
  if (telugu.test(word)) return word
  return undefined
}

/** A substitution, insertion or deletion. The caller checks script and minimum length. */
export function withinOneEdit(first: string, second: string): boolean {
  if (Math.abs(first.length - second.length) > 1) return false
  const [short, long] = first.length <= second.length ? [first, second] : [second, first]
  let index = 0
  while (index < short.length && short[index] === long[index]) index++
  return short.slice(index + Number(short.length === long.length)) === long.slice(index + 1)
}

export function tolerantIndicWord(pattern: string, token: string): boolean {
  const stem = pattern.endsWith('*')
  const root = stem ? pattern.slice(0, -1) : pattern
  const expected = indicComparisonKey(root)
  const actual = indicComparisonKey(token)
  if (!expected || !actual || devanagari.test(root) !== devanagari.test(token)) return false
  if (!stem) return withinOneEdit(expected, actual)
  return [-1, 0, 1].some(extra => {
    const length = expected.length + extra
    return length >= 5 && actual.length >= length && withinOneEdit(expected, actual.slice(0, length))
  })
}
