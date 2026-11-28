const devanagari = /^[\u0900-\u097f]+$/u
const telugu = /^[\u0c00-\u0c7f]+$/u
const nasalClusters = /ङ्(?=[क-घ])|ञ्(?=[च-झ])|ण्(?=[ट-ढ])|न्(?=[त-ध])|म्(?=[प-भ])/gu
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

export type IndicSoundWord = { key: string; script: 'hi' | 'te'; aksharas: readonly string[] }

export function indicSoundWord(word: string): IndicSoundWord | undefined {
  const key = indicPhoneticKey(word)
  if (!key) return undefined
  // Virama followed by another letter keeps the conjunct inside one akshara.
  const aksharas = Array.from(word.matchAll(/\p{L}(?:[\u094d\u0c4d]\p{L}|\p{M})*/gu),
    ([unit]) => indicPhoneticKey(unit) ?? unit)
  return aksharas.length ? { key, script: devanagari.test(word) ? 'hi' : 'te', aksharas } : undefined
}

export function aksharaEditLimit(length: number) {
  return length >= 6 ? 2 : length >= 3 ? 1 : 0
}

function withinAksharaEdits(expected: readonly string[], heard: readonly string[], limit: number) {
  if (Math.abs(expected.length - heard.length) > limit) return false
  if (limit === 1) {
    const [shorter, longer] = expected.length <= heard.length ? [expected, heard] : [heard, expected]
    let first = 0
    while (first < shorter.length && shorter[first] === longer[first]) first++
    for (let i = first + Number(shorter.length === longer.length); i < shorter.length; i++) {
      if (shorter[i] !== longer[i + longer.length - shorter.length]) return false
    }
    return true
  }
  let previous = Array.from({ length: heard.length + 1 }, (_, i) => i)
  for (const [index, unit] of expected.entries()) {
    const row = [index + 1]
    for (const [j, other] of heard.entries()) {
      row.push(Math.min(row[j]! + 1, previous[j + 1]! + 1, previous[j]! + Number(unit !== other)))
    }
    if (row.every(distance => distance > limit)) return false
    previous = row
  }
  return previous[heard.length]! <= limit
}

export function joinIndicWords(first: IndicSoundWord | undefined, second: IndicSoundWord | undefined): IndicSoundWord | undefined {
  if (!first || !second || first.script !== second.script) return undefined
  return { key: first.key + second.key, script: first.script, aksharas: [...first.aksharas, ...second.aksharas] }
}

function fuzzySound(expected: IndicSoundWord, heard: IndicSoundWord, stem: boolean, limit: number,
  shortestJoinedPart = Infinity, lastPartStart = 0,
) {
  if (!limit || expected.script !== heard.script) return false
  // An edited join must not consume the full length of a fragment as noise.
  const keepsFragments = (length: number) =>
    length >= 3 && length > lastPartStart && Math.abs(expected.aksharas.length - length) < shortestJoinedPart
  if (!stem) return keepsFragments(heard.aksharas.length) && withinAksharaEdits(expected.aksharas, heard.aksharas, limit)
  for (let length = expected.aksharas.length - limit; length <= expected.aksharas.length + limit; length++) {
    if (length <= heard.aksharas.length && keepsFragments(length)
      && withinAksharaEdits(expected.aksharas, heard.aksharas.slice(0, length), limit)) return true
  }
  return false
}

type SoundWords = readonly (IndicSoundWord | undefined)[]

export function matchIndicPattern(pattern: readonly string[], expectedWords: SoundWords,
  transcript: readonly string[], heardWords: SoundWords, start: number, allowEdits = false,
): number | undefined {
  const matches = (a: string, b: string, prefix: boolean) => a === b || (prefix && b.startsWith(a))
  function walk(word: number, token: number, joined: boolean, edited: boolean): number | undefined {
    const expected = pattern[word]
    if (expected === undefined) return token
    const heard = transcript[token]
    if (heard === undefined) return undefined
    const stem = expected.endsWith('*')
    const sound = expectedWords[word]
    const heardSound = heardWords[token]
    const advance = (a: IndicSoundWord | undefined, b: IndicSoundWord | undefined, prefix: boolean,
      nextWord: number, nextToken: number, hasJoin: boolean, shortestPart?: number, lastPartStart?: number) => {
      if (!a || !b) return undefined
      if (a.key.length >= 3 && matches(a.key, b.key, prefix)) return walk(nextWord, nextToken, hasJoin, edited)
      if (allowEdits && !edited && fuzzySound(a, b, prefix, aksharaEditLimit(a.aksharas.length), shortestPart, lastPartStart)) {
        return walk(nextWord, nextToken, hasJoin, true)
      }
      return undefined
    }

    if (matches(stem ? expected.slice(0, -1) : expected, heard, stem)) {
      const end = walk(word + 1, token + 1, joined, edited)
      if (end !== undefined) return end
    } else {
      const end = advance(sound, heardSound, stem, word + 1, token + 1, joined)
      if (end !== undefined) return end
    }
    if (joined || !sound || !heardSound) return undefined

    // Permit one split or merge of up to three words within a cue.
    let split: IndicSoundWord | undefined = heardSound
    let merged: IndicSoundWord | undefined = sound
    let shortestSplit = heardSound.aksharas.length
    let shortestMerge = sound.aksharas.length
    for (let extra = 1; extra <= 2; extra++) {
      const splitAt = split?.aksharas.length
      const nextHeard = heardWords[token + extra]
      shortestSplit = Math.min(shortestSplit, nextHeard?.aksharas.length ?? 0)
      split = joinIndicWords(split, nextHeard)
      const splitEnd = advance(sound, split, stem, word + 1, token + extra + 1, true, shortestSplit, splitAt)
      if (splitEnd !== undefined) return splitEnd

      const nextPattern = pattern[word + extra]
      const previousIsStem = pattern[word + extra - 1]?.endsWith('*')
      const nextSound = expectedWords[word + extra]
      shortestMerge = Math.min(shortestMerge, nextSound?.aksharas.length ?? 0)
      merged = previousIsStem ? undefined : joinIndicWords(merged, nextSound)
      const mergedEnd = advance(merged, heardSound, nextPattern?.endsWith('*') ?? false, word + extra + 1, token + 1, true, shortestMerge)
      if (mergedEnd !== undefined) return mergedEnd
    }
    return undefined
  }
  return walk(0, start, false, false)
}
