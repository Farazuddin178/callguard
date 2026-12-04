import { messageVocabulary, vocabulary, type Cue } from './vocabulary.ts'
import { aksharaEditLimit, indicSoundWord, joinIndicWords, matchIndicPattern, normalizeIndicToken, type IndicSoundWord } from './indic-matching.ts'

export { patternLanguages, type PatternLanguage } from './vocabulary.ts'

export const categories = [
  'credentials', 'impersonation', 'threats', 'isolation', 'urgency',
  'remote-access', 'money-transfer', 'parcel', 'service-disruption', 'advance-fee',
] as const

export type RuleCategory = (typeof categories)[number]

export type MatchSpan = { start: number; end: number }
type Span = MatchSpan
type Clause = {
  evidence: Span[]
  offsets: MatchSpan[]
  cues: ReadonlyMap<Cue, readonly Span[]>
  wordCount: number
  written: boolean
}
type Scope = {
  clause: Clause
  previous?: Clause
  next?: Clause
  afterNext?: Clause
  earlier?: Clause
  thirdPrevious?: Clause
  afterComma: boolean
  linkedNext?: boolean
  previousSegment?: Clause
  live?: boolean
}
type Pattern = { cue: Cue; words: string[]; phonetic: (IndicSoundWord | undefined)[] }

// Allow a general spelling edit only for positive cues. A cue match still
// needs the existing clause, proximity and speech-act checks to fire a rule.
const tolerantCues = new Set<Cue>([
  'credential', 'request', 'digitalArrest', 'legalAction', 'pressure', 'software',
  'install', 'activate', 'transfer', 'protected', 'parcel', 'find', 'contraband',
  'service', 'shutoff', 'benefit', 'fee', 'mobileContext', 'futureShutoff',
  'callerResource', 'verificationTask', 'verificationDetails',
])

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\u093c\u200c\u200d]/gu, '')
}

function words(text: string): string[] {
  return text.match(/[\p{L}\p{M}\p{N}\p{Pc}]+\*?/gu) ?? []
}

// Index the shared vocabulary once. Each clause can contain English and Hindi cues.
const literal = new Map<string, Pattern[]>()
const inflected = new Map<string, Pattern[]>()
const phonetic = new Map<string, Pattern[]>()
const fuzzy = new Map<string, Pattern[]>()
const fuzzyStems = new Map<string, Pattern[]>()
const vocabularyWords = new Set<string>()
const liveVocabularyWords = new Set<string>()
const messageVocabularyWords = new Set<string>()
const messageCues = new Set(Object.keys(messageVocabulary))
const liveCues = new Set<Cue>(['explicitCredential', 'hypotheticalCredential', 'deliveryActor', 'bankingContext', 'explicitProtected'])
let maxFuzzyWordLength = 0

function sharedSoundPairs(aksharas: readonly string[]) {
  const pairs = new Set<string>()
  for (const [index, unit] of aksharas.entries()) {
    for (let next = index + 1; next < aksharas.length; next++) pairs.add(`${unit}/${aksharas[next]}`)
  }
  return pairs
}

function indexPattern<K>(index: Map<K, Pattern[]>, key: K, pattern: Pattern) {
  const group = index.get(key) ?? []
  group.push(pattern)
  index.set(key, group)
}

for (const cue of Object.keys(vocabulary) as Cue[]) {
  for (const entry of vocabulary[cue]) {
    const pattern = words(normalize(entry)).map(normalizeIndicToken)
    const wordIndex = liveCues.has(cue) ? liveVocabularyWords
      : messageCues.has(cue) ? messageVocabularyWords : vocabularyWords
    for (const word of pattern) wordIndex.add(word.replace(/\*$/u, ''))
    const first = pattern[0]
    if (!first) continue
    const matchingStems = first.endsWith('*')
    const index = matchingStems ? inflected : literal
    const key = matchingStems ? first.charAt(0) : first
    const sounds = pattern.map(word => {
      const sound = indicSoundWord(word.replace(/\*$/u, ''))
      // Short Hindi negation words need their own spelling, since PIN can sound like "without".
      if (cue === 'negation' && sound && sound.aksharas.length < 3) return undefined
      return sound
    })
    const rulePattern = { cue, words: pattern, phonetic: sounds }
    indexPattern(index, key, rulePattern)
    const phoneticInitial = sounds[0]?.key.charAt(0)
    if (phoneticInitial) indexPattern(phonetic, phoneticInitial, rulePattern)
    if (!tolerantCues.has(cue)) continue

    let sound = sounds[0]
    for (let end = 0; end < 3 && sound; end++) {
      const length = sound.aksharas.length
      const limit = aksharaEditLimit(length)
      const stem = pattern[end]?.endsWith('*')
      if (limit) {
        maxFuzzyWordLength = Math.max(maxFuzzyWordLength, length + limit)
        // An allowed edit leaves at least two unchanged aksharas in order.
        for (const pair of sharedSoundPairs(sound.aksharas)) {
          if (stem) indexPattern(fuzzyStems, pair, rulePattern)
          else for (let size = length - limit; size <= length + limit; size++) {
            indexPattern(fuzzy, `${size}:${pair}`, rulePattern)
          }
        }
      }
      sound = stem ? undefined : joinIndicWords(sound, sounds[end + 1])
    }
  }
}

const urlPattern = /(?:https?:\/\/|www\.)[^\s<>"'“”‘’।॥]*[^\s<>"'“”‘’।॥.,!?;:)\]]|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|in|gov|edu)\b(?:\/[^\s<>"'“”‘’।॥]*[^\s<>"'“”‘’।॥.,!?;:)\]])?/giu
const emailPattern = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/iu
const phonePattern = /(?:\+91[ -]?)?(?:[0-9]{5}[ -][0-9]{5}|[0-9]{10}|[0-9]{3}[- ][0-9]{3}[- ][0-9]{4})(?![0-9])/u
const spelledWord = /[a-z](?:[-‐‑][a-z]){2,}(?![a-z0-9])/iu
const substitutedWord = /[a-z0-9@]+/iu
const wordPattern = /[\p{L}\p{M}\p{N}\p{Pc}]+/u
const wholeUrl = new RegExp(`^(?:${urlPattern.source})$`, 'iu')
export const isBareLink = (text: string) => wholeUrl.test(text.trim())
const wholePhone = new RegExp(`^(?:${phonePattern.source})$`, 'u')
const scanPattern = new RegExp(
  `${emailPattern.source}|${urlPattern.source}|${phonePattern.source}|${spelledWord.source}|(?:${substitutedWord.source})(?!${wordPattern.source})|${wordPattern.source}`,
  'giu',
)
const substitutions: Readonly<Record<string, string>> = { '@': 'a', '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b' }

function comparisonWord(word: string, live: boolean, written: boolean): string {
  if (/^[a-z](?:[-‐‑][a-z])+$/iu.test(word)) return word.replace(/[-‐‑]/gu, '')
  if (!/^[a-z0134578@]+$/iu.test(word) || word.length < 4
    || !/[a-z].*[a-z]/iu.test(word) || !/[0134578@]/u.test(word)) return normalizeIndicToken(word)
  const decode = (one: string) => word.replace(/[0134578@]/gu, char => char === '1' ? one : substitutions[char]!)
  const decoded = decode('i')
  const known = (candidate: string) => vocabularyWords.has(candidate) || (live && liveVocabularyWords.has(candidate))
    || (written && messageVocabularyWords.has(candidate))
  if (known(decoded)) return decoded
  const withL = decode('l')
  return known(withL) ? withL : word
}

function scan(text: string, offset: number, live: boolean, written = !live): Clause {
  // An asterisk in a transcript is punctuation. Stems apply only in the vocabulary.
  const matches: RegExpExecArray[] = []
  for (let match = scanPattern.exec(text); match; match = scanPattern.exec(text)) matches.push(match)
  // Comparison keys can change length. Evidence offsets use the original tokens.
  const tokens = matches.map(([word]) => comparisonWord(word, live, written))
  const sounds = tokens.map(indicSoundWord)
  const offsets = matches.map(match => ({ start: offset + match.index, end: offset + match.index + match[0].length }))
  const cues = new Map<Cue, Span[]>()
  const approximations: { cue: Cue; span: Span }[] = []
  function record(cue: Cue, start: number, end: number) {
    const group = cues.get(cue) ?? []
    group.push({ start, end })
    cues.set(cue, group)
  }
  for (const [start, token] of tokens.entries()) {
    if (wholeUrl.test(token)) {
      record('url', start, start + 1)
      if (/\.apk(?:[?#]|$)/iu.test(token)) record('apkUrl', start, start + 1)
      continue
    }
    if (wholePhone.test(token)) record('phoneNumber', start, start + 1)
    if (/^\p{Nd}+$/u.test(token)) {
      record('amount', start, start + 1)
      if (written && token.length >= 4 && token.length <= 8) record('noticeValue', start, start + 1)
    }
    let sound = sounds[start]
    const direct = new Set([...(literal.get(token) ?? []), ...(inflected.get(token.charAt(0)) ?? []),
      ...(phonetic.get(sound?.key.charAt(0) ?? '') ?? [])])
    for (const { cue, words, phonetic } of direct) {
      if ((!live && liveCues.has(cue)) || (!written && messageCues.has(cue))) continue
      const end = matchIndicPattern(words, phonetic, tokens, sounds, start)
      if (end !== undefined) record(cue, start, end)
    }

    const similar = new Set<Pattern>()
    for (let end = start; end < start + 3 && sound; end++) {
      for (const pair of sharedSoundPairs(sound.aksharas.slice(0, maxFuzzyWordLength))) {
        for (const pattern of fuzzy.get(`${sound.aksharas.length}:${pair}`) ?? []) similar.add(pattern)
        for (const pattern of fuzzyStems.get(pair) ?? []) similar.add(pattern)
      }
      sound = joinIndicWords(sound, sounds[end + 1])
    }

    for (const pattern of direct) {
      if (tolerantCues.has(pattern.cue) && pattern.phonetic.some(Boolean)) similar.add(pattern)
    }
    for (const { cue, words, phonetic } of similar) {
      if (cues.get(cue)?.some(point => point.start <= start && start < point.end)) continue
      const end = matchIndicPattern(words, phonetic, tokens, sounds, start, true)
      if (end !== undefined) approximations.push({ cue, span: { start, end } })
    }
  }
  for (const { cue, span } of approximations) {
    if (!cues.get(cue)?.some(point => overlaps(point, span))) record(cue, span.start, span.end)
  }
  return { cues, wordCount: tokens.length, offsets, evidence: [], written }
}

const defaultGap = 6
const spans = (clause: Clause | undefined, cue: Cue): readonly Span[] => clause?.cues.get(cue) ?? []
const has = (clause: Clause | undefined, cue: Cue) => spans(clause, cue).length > 0
const gap = (a: Span, b: Span) => Math.max(b.start - a.end, a.start - b.end, 0)
const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end
const enclosing = (a: Span, b: Span): Span => ({
  start: Math.min(a.start, b.start),
  end: Math.max(a.end, b.end),
})

function near(clause: Clause, point: Span, cue: Cue, within = defaultGap): boolean {
  return spans(clause, cue).some((other) => gap(point, other) <= within)
}

function pair(
  clause: Clause,
  first: Cue,
  second: Cue,
  within = defaultGap,
  check: (a: Span, b: Span) => boolean = () => true,
  collect = true,
): boolean {
  return spans(clause, first).some(a => spans(clause, second).some(b => {
    if (gap(a, b) > within || !check(a, b)) return false
    if (collect) clause.evidence.push(a, b)
    return true
  }))
}

function cueMatches(clause: Clause, cue: Cue, check: (span: Span) => boolean) {
  const point = spans(clause, cue).find(check)
  if (!point) return false
  clause.evidence.push(point)
  return true
}

function neighbor({ previous, next }: Scope, cue: Cue): boolean {
  return has(previous, cue) || has(next, cue)
}

function negated(clause: Clause, action: Span, subject = action, allowInternal = false, followingGap = 1): boolean {
  const evidence = enclosing(action, subject)
  if (!allowInternal && spans(clause, 'terminalDenial').some(no =>
    no.end >= clause.wordCount - 2 && no.start >= action.start - 1 && gap(no, evidence) <= 6)) return true
  return spans(clause, 'negation').some((no) => {
    if (allowInternal && no.start >= action.start && no.end <= action.end) return false
    // In "pay here to avoid a penalty", the purpose clause qualifies the penalty.
    if (no.start >= evidence.end && spans(clause, 'preventivePurpose').some(purpose =>
      purpose.start < no.start && purpose.end === no.end)) return false
    // Allows forms such as "never directly share", "click mat karna" and "fee nahi hai".
    return (no.end <= action.start && action.start - no.end <= 2
      && (no.end > evidence.start || evidence.start - no.end <= 3))
    || (no.start >= action.end && no.start - action.end <= followingGap)
    || (no.start >= evidence.end && no.start - evidence.end <= followingGap)
    || (no.start < action.end && no.end > action.start)
  })
}

function attributedDirectives(clause: Clause, before = clause.wordCount): Span[] {
  const speakers = [...spans(clause, 'thirdPerson'), ...spans(clause, 'scamActor')]
  return spans(clause, 'directiveReport').filter((frame) =>
    speakers.some((speaker) =>
      speaker.start < before && speaker.start <= frame.start && gap(speaker, frame) <= 16),
  )
}

function protective(part: Clause | undefined) {
  return has(part, 'protectiveResponse') || has(part, 'terminalDenial') ||
    (part !== undefined && spans(part, 'advice').some(point => !negated(part, point)))
}

function openQuote(clause: Clause | undefined) {
  return clause !== undefined && spans(clause, 'quoteFrame').some(frame => clause.wordCount - frame.end <= 1)
}

function reported({ clause, previous, next, afterNext, afterComma, previousSegment, live }: Scope, evidence: Span): boolean {
  // A warning conditional needs a protective response. Mere mentions of scams or
  // scammers carry no suppression. A reported quote stays inside its own clause.
  const hasCorrection = (part: Clause | undefined) => has(part, 'correctionFrame') && protective(part)
  if (hasCorrection(next) || hasCorrection(clause) || has(next, 'correctionFrame') && protective(afterNext)) return true
  if (spans(clause, 'quoteFrame').some(frame => !overlaps(frame, evidence) && (
    frame.end <= evidence.start && gap(frame, evidence) <= 18
    || frame.start >= evidence.end && gap(frame, evidence) <= 7 && (live || protective(clause) || protective(next))))) return true
  if (openQuote(previousSegment) || (afterComma && openQuote(previous))) return true
  if (has(clause, 'conditionalReport') && (protective(clause) || (next && protective(next)))) {
    const frames = spans(clause, 'conditionalReport')
    if (frames.some((frame) => frame.start <= evidence.start || gap(frame, evidence) <= defaultGap)) {
      return true
    }
  }
  if (spans(clause, 'reported').some((frame) => frame.start <= evidence.start)) return true
  if (spans(clause, 'menuExample').some(frame => frame.end <= evidence.start)
    || (afterComma && previous && spans(previous, 'menuExample').some(frame => frame.end === previous.wordCount))) {
    return true
  }
  // Reporting verbs usually introduce the quote in English and can follow it
  // in Hindi. A warning notice can supply an omitted subject.
  const directives = has(clause, 'warningNotice') || has(previous, 'warningNotice')
    ? spans(clause, 'directiveReport')
    : attributedDirectives(clause, evidence.start)
  if (directives.some((frame) => frame.end <= evidence.start
    || (frame.start >= evidence.start && gap(frame, evidence) <= 5))) return true
  if (afterComma && previous && attributedDirectives(previous).some((frame) =>
    frame.end === previous.wordCount,
  )) return true
  if (spans(clause, 'news').some((frame) => frame.start <= evidence.end)
    || (has(clause, 'news') && has(clause, 'attribution'))) return true
  if (pair(clause, 'topic', 'explanationFrame', 4, (_, frame) => frame.end <= evidence.end, false)) return true
  return pair(clause, 'thirdPerson', 'attribution', 18, (actor, quote) =>
    actor.start <= evidence.start && (quote.start <= evidence.start || gap(quote, evidence) <= 5), false,
  )
}

function direct(scope: Scope, action: Span, object: Span, followingNegationGap = 1): boolean {
  return !negated(scope.clause, action, object, false, followingNegationGap)
    && !reported(scope, enclosing(action, object))
}

function instruction(scope: Scope, action: Span, object: Span, followingNegationGap = 1): boolean {
  // "We install it" and "tell us to install it" are different speech acts.
  // A first-person request such as "I need your PIN" uses its own request cue.
  return direct(scope, action, object, followingNegationGap) && !spans(scope.clause, 'nonListener')
    .some((actor) => actor.end === action.start)
}

function listenerInstruction(scope: Scope, action: Span, object: Span, followingNegationGap = 1): boolean {
  return instruction(scope, action, object, followingNegationGap)
    && !spans(scope.clause, 'announcedAction').some(actor => actor.end === action.start)
}

function requestCredential(scope: Scope, explicit = false): boolean {
  const { clause } = scope
  if (clause.written && writtenCredentialDisclosure(scope)) return true
  const requested = (action: Span, object: Span) => {
    if (!instruction(scope, action, object)) return false
    if (spans(clause, 'credentialMessageNoun').some(noun => overlaps(noun, action))) return false
    const evidence = enclosing(action, object)
    if (spans(clause, 'credentialDisclaimer').some(denial =>
      denial.end <= evidence.start && spans(clause, 'credentialDenialList').some(join =>
        join.start >= denial.end && join.start <= action.start && gap(join, action) <= 2)
      || denial.end <= action.start && gap(denial, action) <= 2)) return false
    if (near(clause, object, 'homeNetwork', 2)) return false
    if (explicit && has(clause, 'hypotheticalCredential')) return false
    // A doorstep handoff is a different recipient. A request to tell the caller
    // still counts, even when the caller uses a delivery story as a pretext.
    if (near(clause, action, 'toCaller', 3)) return true
    const request = evidence
    const otp = spans(clause, 'handoffOtp').some(otp => overlaps(object, otp))
    if (explicit && otp && [clause, scope.previous].some(context => has(context, 'inPerson') && has(context, 'deliveryActor'))) return false
    const doorstepHandoff = near(clause, object, 'deliveryProof', 2)
      && near(clause, request, 'inPerson', 8)
      && (otp || near(clause, request, 'recipientMarker', 4))
    const deliveryOtp = otp && near(clause, request, 'deliveryHandoff', 4)
    return !doorstepHandoff && !deliveryOtp && !near(clause, request, 'deliveryRecipient', 5)
  }
  if (explicit) return pair(clause, 'request', 'explicitCredential', 9, requested)
  return pair(clause, 'request', 'credential', 9, requested)
    || pair(clause, 'request', 'remoteSessionCredential', 9, (action, object) =>
      listenerInstruction(scope, action, object) && requested(action, object))
    || pair(clause, 'screenCodeIntro', 'code', 0, (intro, code) =>
      intro.end === code.start && pair(clause, 'request', 'code', 9, (action, object) =>
        object === code && requested(action, enclosing(intro, code))))
    || pair(clause, 'request', 'code', 9, (action, object) =>
      near(clause, object, 'codeContext', 4) && requested(action, object),
    )
}

function caseAboutListener(scope: Scope): boolean {
  const { clause } = scope
  return pair(clause, 'legalProceeding', 'target', 5, (legalCase, target) =>
    direct(scope, legalCase, target), false)
    // In an officer's introduction, a short case notice can leave the listener implied.
    || spans(clause, 'caseNotice').some(point =>
      direct(scope, point, point) && ((point.start === 0 && point.end === clause.wordCount)
        || (near(clause, point, 'video', 4) && (point.start === 0 || near(clause, point, 'agency', 4)))))
}

function claimAuthority(scope: Scope, collect = true): boolean {
  const { clause } = scope
  return pair(clause, 'claim', 'agency', 7, (action, agency) => direct(scope, action, agency), collect)
    || pair(clause, 'authoritySource', 'agency', 4, (source, agency) =>
      near(clause, enclosing(source, agency), 'speaking', 4) && direct(scope, source, agency), collect,
    )
    || pair(clause, 'role', 'agency', 4, (role, agency) => {
      if (has(clause, 'employment') || !direct(scope, role, agency)) return false
      const title = enclosing(role, agency)
      const introduces = spans(clause, 'rolePresentation').some(point =>
        point.start === title.end && point.end === clause.wordCount)
      const standalone = title.start === 0 && title.end === clause.wordCount && gap(role, agency) === 0
      const sourceInsideTitle = spans(clause, 'authoritySource').some(source =>
        title.start < source.start && source.end < title.end)
      const joinedToNotice = title.start === 0 && gap(role, agency) === 0
        && spans(clause, 'caseNotice').some(notice => notice.start === title.end
          && near(clause, notice, 'video', 4) && direct(scope, notice, notice))
      return near(clause, title, 'speaker', 5) || sourceInsideTitle
        || (title.start === 0 && introduces) || joinedToNotice
        || (standalone && !!scope.next
          && caseAboutListener({ clause: scope.next, previous: clause, afterComma: false }))
    }, collect)
}

function threaten(scope: Scope, collect = true): boolean {
  const { clause } = scope
  if (has(clause, 'lossReport')) return false
  const separateThreat = (action: Span, object: Span) => {
    const routineRegistration = spans(clause, 'mandateRegistration').some(registration => overlaps(action, registration))
      && near(clause, action, 'routineDebit', 9) && near(clause, action, 'account', 7)
      && !has(clause, 'legalProceeding')
    return !routineRegistration
      && !spans(clause, 'digitalArrest').some((point) => overlaps(point, action) || overlaps(point, object))
      && direct(scope, action, object)
  }
  return pair(clause, 'legalAction', 'case', 5, (action, object) =>
    near(clause, enclosing(action, object), 'target', 8) && separateThreat(action, object), collect,
  ) || pair(clause, 'legalAction', 'legalProceeding', 5, (action, object) => {
    const threatStart = Math.min(action.start, object.start)
    return separateThreat(action, object) && spans(clause, 'paymentUltimatum').some(condition =>
      condition.end <= threatStart && threatStart - condition.end <= 4
      && spans(clause, 'feePayment').some(payment => payment.end <= condition.start
        && condition.start - payment.end <= 12 && instruction(scope, payment, payment)))
  }, collect
  ) || pair(clause, 'legalAction', 'target', 4, (action, target) =>
    // A bare threat to arrest or take someone into custody has no separate case noun.
    near(clause, action, 'case', 0) && separateThreat(action, target), collect,
  )
}

function controlVideo(scope: Scope): boolean {
  const { clause } = scope
  const prior = priorScopes(scope)
  const priorThreat = prior.some(context => threaten(context, false))
  const authorityCase = () => {
    const nearby = [scope, ...prior]
    if (scope.afterComma && scope.thirdPrevious) {
      nearby.push({ clause: scope.thirdPrevious, next: scope.earlier, afterComma: false })
    }
    return nearby.some(caseAboutListener) && nearby.some(context => claimAuthority(context, false))
  }
  return cueMatches(clause, 'noDisconnect', (point) => !reported(scope, point))
    || pair(clause, 'disconnect', 'call', 5, (action, call) =>
      negated(clause, action, call) && !reported(scope, enclosing(action, call)),
    )
    || pair(clause, 'stay', 'video', 5, (action, video) =>
      (near(clause, enclosing(action, video), 'control') || neighbor(scope, 'claim') || priorThreat)
      && direct(scope, action, video),
    )
    || (priorThreat && pair(clause, 'stay', 'exclusiveVideo', 4, (action, video) => instruction(scope, action, video)))
    || pair(clause, 'video', 'control', 4, (video, control) =>
      direct(scope, control, video),
    )
    || (has(clause, 'video') && ([scope, ...prior].some(context =>
      pair(context.clause, 'agency', 'investigation', 5, (agency, investigation) =>
        near(context.clause, enclosing(agency, investigation), 'target', 5)
        && direct(context, investigation, agency), false)) || authorityCase())
      // A following "and don't tell anyone" negates disclosure, not the camera command.
      && (pair(clause, 'stay', 'video', 5, (action, video) => instruction(scope, action, video, 0))
        || pair(clause, 'cameraOff', 'video', 3, (action, video) =>
          negated(clause, action, video) && !reported(scope, enclosing(action, video)))))
}

function demandSecrecy(scope: Scope): boolean {
  const { clause } = scope
  if (has(clause, 'surprise') || has(scope.next, 'surprise')) return false
  // A warning about an issued code can refer back to it after a validity sentence.
  const { previous, earlier } = scope
  const followsIssuedCode = previous && (issuedCode(previous)
    || has(previous, 'noticeValidity') && earlier && issuedCode(earlier))
  if (clause.written && followsIssuedCode && spans(clause, 'family').every(person =>
    spans(clause, 'noticeAnyone').some(anyone => overlaps(person, anyone)))
    && pair(clause, 'noticeDisclosure', 'noticePronoun', 5, (action, code) => negated(clause, action, code), false)) return false
  return cueMatches(clause, 'secrecy', (point) =>
    !near(clause, point, 'credential', 5) && !near(clause, point, 'paymentPin', 5) && !reported(scope, point),
  ) || pair(clause, 'conceal', 'family', 4, (action, family) => instruction(scope, action, family))
    || pair(clause, 'disclosure', 'family', 7, (action, family) =>
    negated(clause, action, family) && !near(clause, action, 'credential', 5) && !near(clause, action, 'paymentPin', 5)
    && !reported(scope, enclosing(action, family)),
  )
}

function pushTransfer(scope: Scope, protectionCue: 'protected' | 'explicitProtected' = 'protected'): boolean {
  const { clause } = scope
  return pair(clause, 'transfer', 'account', 8, (action, account) => {
    if (!instruction(scope, action, account)
      || spans(clause, 'depositNoun').some((noun) => overlaps(action, noun))) return false

    return cueMatches(clause, protectionCue, (protection) => {
      if (gap(account, protection) > 2) return false
      const accountPhrase = enclosing(account, protection)
      const from = spans(clause, 'sourceBefore').some((marker) =>
        marker.end <= accountPhrase.start && gap(marker, accountPhrase) <= 2,
      ) || spans(clause, 'sourceAfter').some((marker) => marker.start === accountPhrase.end)
      return !from
    })
  })
}

function claimParcel(scope: Scope): boolean {
  const { clause, previous, next } = scope
  const illicit = (context: Scope, words: Span, associated = words) =>
    !negated(context.clause, words, associated, true) && !reported(context, enclosing(words, associated))
  const targeted = pair(clause, 'parcel', 'owner', 7, (parcel, owner) =>
    !reported(scope, enclosing(parcel, owner)),
  ) || pair(clause, 'parcel', 'possessive', 2, (parcel, owner) =>
    owner.end <= parcel.start && !near(clause, owner, 'identifier', 1)
    && !reported(scope, enclosing(parcel, owner)),
  ) || pair(clause, 'parcel', 'identifierLink', 9, (parcel, link) =>
    spans(clause, 'identifier').some((identifier) =>
      gap(identifier, link) <= 7 && near(clause, identifier, 'possessive', 1)
      && !negated(clause, link, identifier) && !reported(scope, enclosing(parcel, identifier)),
    ),
  ) || pair(clause, 'illicitParcel', 'parcelIdentity', 6, (parcel, identity) => illicit(scope, parcel, identity))
  if (!targeted) return false
  return [clause, previous, next].some(nearby => {
    if (!nearby) return false
    const context = nearby === clause ? scope : { clause: nearby, afterComma: false }
    const found = (find: Span, item: Span) => direct(context, find, item)
    return pair(nearby, 'find', 'contraband', 5, found) || pair(nearby, 'seized', 'asrDrug', 3, found)
      || cueMatches(nearby, 'illicitParcel', point => illicit(context, point))
  })
}

function demandFee(scope: Scope): boolean {
  const { clause, earlier, previous } = scope
  const claimWasMade = (cue: Cue) => [clause, previous, earlier].some(part =>
    part && cueMatches(part, cue, point => direct(part === clause ? scope : { clause: part, afterComma: false }, point, point)))
  const requested = (action: Span, fee: Span) => !overlaps(action, fee) && instruction(scope, action, fee)
  const release = claimWasMade('releaseBenefit') || claimWasMade('parcel') || claimWasMade('prize')
    || claimWasMade('benefit') || claimWasMade('jobOffer') || claimWasMade('investmentPitch')
  if (release && hasDirectCue(scope, 'activationFee')) return true
  if (clause.written && (release || claimWasMade('deliveryIssue') || claimWasMade('incomingPayment'))
    && (['feePayment', 'writtenPayment', 'paymentRequired'] as const).some(action => pair(clause, action, 'feeRelease', 10,
      (pay, fee) => requested(pay, fee) && !negated(clause, fee, pay, false, 2)
        && !near(clause, enclosing(pay, fee), 'deliveryHandoff', 7)))) return true
  const releasePayment = (pay: Span, fee: Span) => {
    if (!requested(pay, fee) || negated(clause, fee, pay, false, 2)) return false
    if (nearbyScopes(scope).some(suppliedRoute)) return true
    if (!release) return false
    const request = enclosing(pay, fee)
    const atHandoff = near(clause, request, 'inPerson', 6) || near(clause, request, 'deliveryHandoff', 6)
    return !(atHandoff && near(clause, request, 'deliveryRecipient', 5)
      && !near(clause, fee, 'customsFee', 3) && !near(clause, pay, 'toCaller', 3))
  }
  if ((['feePayment', 'writtenPayment'] as const).some(action => pair(clause, action, 'releaseCharge', 10, releasePayment))) return true
  if (pair(clause, 'feePayment', 'jobFee', 7, (action, fee) => requested(action, fee) && claimWasMade('jobOffer'))
    || pair(clause, 'feePayment', 'amount', 5, (action, fee) => requested(action, fee)
      && near(clause, enclosing(action, fee), 'registration', 5) && claimWasMade('jobOffer'))) return true

  const customsParcel = (context: Scope) => pair(context.clause, 'parcel', 'customsHold', 12,
    (parcel, hold) => direct(context, hold, parcel))
  if (withClaim(scope, customsParcel, () => pair(clause, 'feePayment', 'customsFee', 8, requested))) return true

  const paidWithdrawal = (action: Span, payment: Span) => requested(action, payment)
    && claimWasMade('paidTask')
  if (pair(clause, 'taskTopUp', 'withdrawal', 10, paidWithdrawal)
    || (['amount', 'fee'] as const).some(cue => pair(clause, 'feePayment', cue, 7, (action, payment) =>
      near(clause, enclosing(action, payment), 'withdrawal', 10) && paidWithdrawal(action, payment)))) return true

  const claimFollowsBenefit = has(previous, 'collect') && has(earlier, 'benefit')
  if (!has(clause, 'benefit') && !neighbor(scope, 'benefit') && !claimFollowsBenefit) return false
  return pair(clause, 'pay', 'fee', 6, (action, fee) => direct(scope, action, fee))
    || pair(clause, 'pay', 'collect', 6, (action, purpose) => direct(scope, action, purpose))
}

function linkRequest(scope: Scope): boolean {
  const { clause } = scope
  const requested = (action: Span, target: Span) => instruction(scope, action, target)
  return pair(clause, 'activate', 'link', 6, requested)
    || pair(clause, 'activate', 'url', 3, requested)
    || (['url', 'link'] as const).some(target => pair(clause, 'appInstall', target, 12,
      (action, destination) => listenerInstruction(scope, action, destination)))
    || messageLink(scope)
    || indirectVerificationLink(scope)
    || (clause.written && (['transactionAction', 'deliveryAction', 'writtenPayment'] as const)
      .some(action => tiedMessageRoute(scope, action)))
    || (['url', 'link', 'linkPointer'] as const).some(target =>
      (['verificationAction', 'linkPayment', 'collect', 'reschedule'] as const).some(action =>
        pair(clause, action, target, target === 'linkPointer' ? 4 : 16, (purpose, destination) => requested(purpose, destination)
          && !spans(clause, 'activate').some(open => gap(open, destination) <= 3
            && negated(clause, open, destination)))))
}

function messageLink(scope: Scope): boolean {
  const { clause } = scope
  return (['url', 'link'] as const).some(destination =>
    pair(clause, 'messageSubmit', destination, 18, (action, link) =>
      instruction(scope, action, link) && !spans(clause, 'activate').some(open =>
        gap(open, link) <= 3 && negated(clause, open, link))))
    || cueMatches(clause, 'url', point => clause.wordCount === 1 && direct(scope, point, point))
}

function callbackRequest(scope: Scope): boolean {
  const { clause } = scope
  const contact = (action: Span, number: Span) => !near(clause, enclosing(action, number), 'knownContact', 8)
    && instruction(scope, action, number)
  return (['callback', 'messageCallback'] as const).some(action =>
    (['phoneNumber', 'suppliedDesk', 'suppliedCallback'] as const).some(destination =>
      pair(clause, action, destination, 10, contact)))
}

function suppliedRoute(scope: Scope): boolean {
  return linkRequest(scope) || callbackRequest(scope)
}

function nearbyScopes(scope: Scope): Scope[] {
  const { clause, next } = scope
  const nearby = [scope, ...priorScopes(scope)]
  if (next) nearby.push({ clause: next, previous: clause, afterComma: false })
  return nearby
}

function messageScopes(scope: Scope): Scope[] {
  const contexts = nearbyScopes(scope)
  if (scope.thirdPrevious) contexts.push({ clause: scope.thirdPrevious, next: scope.earlier, afterComma: false })
  return contexts
}

function hasDirectCue(scope: Scope, cue: Cue): boolean {
  return cueMatches(scope.clause, cue, point => direct(scope, point, point))
}

function writtenAction(scope: Scope, cue: Cue): boolean {
  return cueMatches(scope.clause, cue, action => listenerInstruction(scope, action, action))
}

function tiedMessageRoute(scope: Scope, action: Cue): boolean {
  const { clause, next } = scope
  const requested = (verb: Span, route: Span) => !overlaps(verb, route)
    && listenerInstruction(scope, verb, route)
  return pair(clause, action, 'url', 18, requested)
    || pair(clause, action, 'messageRoute', 12, requested)
    || !!next && next.wordCount === 1 && has(next, 'url') && writtenAction(scope, action)
}

function writtenRoute(scope: Scope, action: Cue): boolean {
  return tiedMessageRoute(scope, action) || writtenAction(scope, action) && linkRequest(scope)
}

function financialActionLink(scope: Scope): boolean {
  return scope.clause.written && (writtenRoute(scope, 'transactionAction') || writtenRoute(scope, 'financialResponse'))
    && messageScopes(scope).some(context => hasDirectCue(context, 'financialPretext')
      || pair(context.clause, 'incomingPayment', 'payoutDetails', 6, (payout, details) => direct(context, payout, details))
      || pair(context.clause, 'taxFiling', 'taxIssue', 14, (filing, issue) => direct(context, issue, filing)))
}

function writtenServiceRestriction(scope: Scope): boolean {
  if (!scope.clause.written || !linkRequest(scope)) return false
  const contexts = messageScopes(scope)
  return !contexts.some(({ clause }) => has(clause, 'maintenance') || has(clause, 'planExpiry'))
    && contexts.some(context => hasDirectCue(context, 'utilityCutoff'))
    && contexts.some(({ clause }) => has(clause, 'service') || has(clause, 'restrictedAsset') || has(clause, 'onlineBanking'))
}

function writtenRestriction(scope: Scope): boolean {
  if (writtenServiceRestriction(scope)) return true
  if (!suppliedRoute(scope)) return false
  return nearbyScopes(scope).some(context => {
    const { clause } = context
    if (has(clause, 'maintenance') || has(clause, 'planExpiry') || has(clause, 'lossReport')) return false
    return (['account', 'service', 'restrictedAsset', 'parcel', 'onlineBanking'] as const).some(object =>
      pair(clause, 'writtenRestriction', object, 14, (action, asset) =>
        direct(context, action, asset) && !negated(clause, asset, action)))
      || hasDirectCue(context, 'enforcementNotice')
      || hasDirectCue(context, 'bankingPretext')
      || pair(clause, 'deliveryDetails', 'parcel', 5, (details, parcel) =>
        near(clause, details, 'deliveryFailure', 10) && direct(context, details, parcel))
  })
}

function messageDetails(scope: Scope): boolean {
  const { clause } = scope
  const requested = (action: Span, details: Span) => instruction(scope, action, details)
    && ((['messageForm', 'url'] as const).some(destination =>
      cueMatches(clause, destination, point => gap(enclosing(action, details), point) <= 14
        && instruction(scope, action, point))) || nearbyScopes(scope).some(suppliedRoute))
  return pair(clause, 'detailsSubmit', 'financialDetails', 12, requested)
    || pair(clause, 'detailsSubmit', 'credential', 12, requested)
}

function writtenDeadline(scope: Scope, routeInClause: boolean): boolean {
  const { clause } = scope
  if (has(clause, 'maintenance') || has(clause, 'planExpiry')) return false
  const deadline = (point: Span) => direct(scope, point, point)
  const clock = (marker: Span, unit: Span) => marker.end <= unit.start
    && direct(scope, marker, unit) && near(clause, enclosing(marker, unit), 'messageSubmit', 8)
  return pair(clause, 'amount', 'deadlineUnit', 0, (amount, unit) => {
    const duration = enclosing(amount, unit)
    return deadline(duration) && (near(clause, duration, 'pressure', 2)
      || near(clause, duration, 'writtenRestriction', 8))
  })
    || pair(clause, 'deadlineMarker', 'deadlineUnit', 3, clock)
    || cueMatches(clause, 'writtenDeadline', point =>
      deadline(point) && (point.end - point.start > 1 || near(clause, point, 'messageSubmit', 6)
        || near(clause, point, 'writtenRestriction', 6)
        || (point.start === 0 && point.end === clause.wordCount)))
    || (routeInClause && cueMatches(clause, 'pressure', point => deadline(point)
      && !near(clause, point, 'deadlineUnit', 8)))
}

function paymentToReceive(scope: Scope): boolean {
  const { clause } = scope
  const related = (action: Span, object: Span) => {
    if (!instruction(scope, action, object)) return false
    const frame = enclosing(action, object)
    return nearbyScopes(scope).some(context => cueMatches(context.clause, 'receiveMoney', point =>
      direct(context, point, point) && (context !== scope || gap(frame, point) <= 14)))
  }
  return pair(clause, 'approveRequest', 'paymentRequest', 8, related)
    || pair(clause, 'detailsSubmit', 'paymentPin', 5, related)
    || pair(clause, 'writtenPayment', 'releaseCharge', 8, (action, fee) =>
      !overlaps(action, fee) && related(action, fee))
    || (clause.written && pair(clause, 'approveRequest', 'paymentRequest', 8, (action, request) =>
      listenerInstruction(scope, action, request) && nearbyScopes(scope).some(context =>
        hasDirectCue(context, 'incomingPayment'))))
}

function giftCardRequest(scope: Scope): boolean {
  const { clause } = scope
  return (['request', 'transfer', 'messageSubmit'] as const).some(action =>
    pair(clause, action, 'giftCode', 8, (send, code) =>
      instruction(scope, send, code) && nearbyScopes(scope).some(context => hasDirectCue(context, 'giftCard'))))
    || (clause.written && pair(clause, 'noticeDisclosure', 'voucherCode', 10, (send, code) =>
      listenerInstruction(scope, send, code) && nearbyScopes(scope).some(context => hasDirectCue(context, 'giftCard'))))
}

function changedPaymentAccount(scope: Scope): boolean {
  const { clause } = scope
  return (['transferMoney', 'paymentBalance', 'paymentObligation', 'account', 'amount'] as const).some(object =>
    pair(clause, 'directedPayment', object, 8, (action, payment) =>
      instruction(scope, action, payment) && !overlaps(action, payment)
      && nearbyScopes(scope).some(context => hasDirectCue(context, 'changedAccount')
        || clause.written && hasDirectCue(context, 'paymentChange'))))
}

function deceptiveEarnings(scope: Scope): boolean {
  const { clause } = scope
  return cueMatches(clause, 'paidWork', work => direct(scope, work, work)
    && nearbyScopes(scope).some(context =>
      cueMatches(context.clause, 'earningPromise', pay => direct(context, pay, pay)
        && (context !== scope || gap(work, pay) <= 16))))
    || cueMatches(clause, 'returnPitch', pitch => !negated(clause, pitch, pitch, false, 3)
      && !reported(scope, pitch) && nearbyScopes(scope).some(context => hasDirectCue(context, 'investmentPitch')))
    || (suppliedRoute(scope) && nearbyScopes(scope).some(context => hasDirectCue(context, 'advanceAllocation')))
    || (clause.written && (cueMatches(clause, 'earningsTask', work => direct(scope, work, work)
      && messageScopes(scope).some(context => hasDirectCue(context, 'taskPay')
        || hasDirectCue(context, 'earningPromise')))
      || messageScopes(scope).some(context => hasDirectCue(context, 'investmentLure'))
        && messageScopes(scope).some(context => hasDirectCue(context, 'investmentProduct')
          || hasDirectCue(context, 'investmentPitch'))
        && (writtenRoute(scope, 'investmentOffer') || writtenAction(scope, 'investmentOffer'))))
}

function supportCallback(scope: Scope): boolean {
  return callbackRequest(scope) && hasDirectCue(scope, 'suppliedDesk')
    && nearbyScopes(scope).some(context => hasDirectCue(context, 'malwareClaim'))
}

function suspiciousLoan(scope: Scope): boolean {
  const lure = (context: Scope, cue: Cue) => cueMatches(context.clause, cue, point =>
    !negated(context.clause, point, point, true) && !reported(context, point))
  const { written } = scope.clause
  return (suppliedRoute(scope) || written && writtenRoute(scope, 'financialResponse'))
    && (written ? messageScopes(scope) : nearbyScopes(scope)).some(context => lure(context, 'loanLure')
      || written && lure(context, 'loanRepair'))
}

function writtenAppInstall(scope: Scope): boolean {
  const { clause } = scope
  if (has(clause, 'appStore')) return false
  return cueMatches(clause, 'apkUrl', apk => direct(scope, apk, apk)
    && !spans(clause, 'install').some(action => gap(action, apk) <= 12 && negated(clause, action, apk)))
    || pair(clause, 'appInstall', 'application', 8, (install, app) =>
      instruction(scope, install, app) && (near(clause, enclosing(install, app), 'url', 12)
        || near(clause, enclosing(install, app), 'link', 10)))
}

function withClaim(
  scope: Scope,
  claim: (scope: Scope) => boolean,
  request: () => boolean,
): boolean {
  const { clause, previous, earlier } = scope
  return request() && (claim(scope) || !!previous && claim({
    clause: previous, previous: earlier, next: clause, afterComma: false,
  }))
}

function priorScopes({ clause, previous, earlier }: Scope): Scope[] {
  if (!previous) return []
  const preceding = { clause: previous, previous: earlier, next: clause, afterComma: false }
  return earlier ? [preceding, { clause: earlier, next: previous, afterComma: false }] : [preceding]
}

function indirectVerificationLink(scope: Scope): boolean {
  const { clause } = scope
  const imminentMobileShutoff = (context: Scope) => pair(context.clause, 'futureShutoff', 'mobileContext', 14,
    (action, mobile) => near(context.clause, action, 'sameDay', 8)
      && near(context.clause, mobile, 'verificationDetails', 7) && direct(context, action, mobile))
  return withClaim(scope, imminentMobileShutoff, () =>
    pair(clause, 'activate', 'verificationTask', 7, (open, verification) =>
      near(clause, open, 'callerResource', 5) && instruction(scope, open, verification)))
}

function accountRestriction(scope: Scope): boolean {
  const { clause } = scope
  const claim = (context: Scope) => (['account', 'onlineBanking'] as const).some(target =>
    pair(context.clause, 'accountRestriction', target, 9, (restriction, account) => direct(context, restriction, account)))
  return withClaim(scope, claim, () =>
    cueMatches(clause, 'signIn', action => instruction(scope, action, action))
    || pair(clause, 'verificationAction', 'verificationDetails', 7, (action, details) =>
      instruction(scope, action, details) && (!near(clause, enclosing(action, details), 'branchVisit', 9) || linkRequest(scope))))
}

function failedDelivery(scope: Scope): boolean {
  const { clause } = scope
  const claim = (context: Scope) => pair(context.clause, 'deliveryFailure', 'parcel', 9,
    (failure, parcel) => !negated(context.clause, failure, parcel, true)
      && !reported(context, enclosing(failure, parcel)))
  const writtenDelivery = () => {
    if (!scope.clause.written || !(writtenRoute(scope, 'deliveryAction') || suppliedRoute(scope))) return false
    const contexts = messageScopes(scope)
    return contexts.some(context => cueMatches(context.clause, 'deliveryIssue', issue =>
      !negated(context.clause, issue, issue, true) && !reported(context, issue)))
      && contexts.some(({ clause }) => has(clause, 'parcel') || has(clause, 'redelivery') || has(clause, 'deliveryActor'))
  }
  return writtenDelivery()
    || withClaim(scope, claim, () =>
    pair(clause, 'verificationAction', 'deliveryDetails', 7,
      (action, details) => instruction(scope, action, details))
    || linkRequest(scope)
    || (!has(clause, 'negation') && cueMatches(clause, 'url', url => direct(scope, url, url)))
    || pair(clause, 'pay', 'fee', 6, (action, fee) =>
      near(clause, enclosing(action, fee), 'redelivery', 8) && instruction(scope, action, fee)))
}

function claimPrize(scope: Scope): boolean {
  const { clause } = scope
  return withClaim(scope, context => cueMatches(context.clause, 'prize', prize =>
    direct(context, prize, prize)), () =>
    pair(clause, 'prizeReply', 'prizeDetails', 10, (action, details) => instruction(scope, action, details))
    || linkRequest(scope)
    || pair(clause, 'collect', 'url', 14, (action, url) => instruction(scope, action, url)))
}

function emergencyTransfer(scope: Scope): boolean {
  const { clause, previous, earlier, next } = scope
  const transferRequested = (action: Span, money: Span) => {
    const request = enclosing(action, money)
    if (!instruction(scope, action, money)) return false
    const urgent = near(clause, request, 'pressure', 8) || near(clause, request, 'urgentTransfer', 8)
    if (urgent && (near(clause, request, 'paymentApp', 7) || near(clause, request, 'phoneNumber', 7))
      && nearbyScopes(scope).some(context => hasDirectCue(context, 'alternateNumber'))) return true
    const destination = [...spans(clause, 'transferDestination'), ...spans(clause, 'suppliedPaymentDestination')]
      .find(point => gap(request, point) <= 7)
      ?? spans(clause, 'paymentRecipient').find(point => gap(request, point) <= 7
        && near(clause, point, 'paymentApp', 1) && direct(scope, action, point))
    const nearby = [clause, previous, earlier, next].filter(part => part !== undefined)
    const upiFailure = nearby.find(part => has(part, 'upiFailure'))
    const secrecy = demandSecrecy(scope) || !!next && demandSecrecy({ clause: next, previous: clause, afterComma: false })
    if (!destination && !upiFailure && !(secrecy && near(clause, request, 'paymentApp', 8))) return false
    if (!secrecy && !near(clause, request, 'pressure', 8) && !near(clause, request, 'urgentTransfer', 8)) return false

    const emergency = nearby.some(part => (['emergency', 'walletLoss'] as const).some(cue => cueMatches(part, cue, point =>
      (part !== clause || gap(request, point) <= 14)
      && !negated(part, point, point, false, cue === 'walletLoss' ? 0 : 1)
      && !reported(part === clause ? scope : { clause: part, afterComma: false }, point))))
    if (!emergency) return false

    if (destination) clause.evidence.push(destination)
    else if (upiFailure) upiFailure.evidence.push(...spans(upiFailure, 'upiFailure'))
    return true
  }
  return (['transferMoney', 'amount', 'paymentApp'] as const).some(money =>
    pair(clause, 'transfer', money, 5, transferRequested))
    || pair(clause, 'paymentApp', 'amount', 1, (action, money) => action.end <= money.start && transferRequested(action, money))
}

function mistakenPaymentReturn(scope: Scope): boolean {
  const { clause, next } = scope
  const upcoming = next && { clause: next, previous: clause, afterComma: false }
  const complaint = (context: Scope, request?: Span) =>
    pair(context.clause, 'repaymentComplaint', 'complaintAuthority', 7, (action, authority) =>
      (!request || gap(enclosing(action, authority), request) <= 12) && direct(context, action, authority))
  const pressured = (request: Span) => (['pressure', 'urgentTransfer', 'repaymentUrgency'] as const).some(cue =>
    cueMatches(clause, cue, time => gap(request, time) <= 7 && direct(scope, time, time))
    || !!upcoming && cueMatches(upcoming.clause, cue, time => direct(upcoming, time, time)))
  const pretext = (context: Scope, incoming: boolean) => {
    const { clause: claim } = context
    return (['transferMoney', 'account', 'paymentApp', 'paymentBalance'] as const).some(cue =>
      pair(claim, 'paymentMistake', cue, 8, (mistake, payment) =>
        direct(context, mistake, payment) && (!incoming
          || claim.written && near(claim, enclosing(mistake, payment), 'incomingDestination', 6)
          || (['paymentReceipt', 'paymentSent'] as const).some(cue =>
          cueMatches(claim, cue, receipt => gap(receipt, enclosing(mistake, payment)) <= 8
            && near(claim, receipt, 'target', 8) && direct(context, receipt, payment))))))
  }
  const requested = (action: Span, returned: Span) => {
    if (!instruction(scope, action, returned)) return false
    if (spans(clause, 'refundPromise').some(point =>
      overlaps(point, action) || (point.end <= action.start && action.start - point.end <= 2))) return false
    const request = enclosing(action, returned)
    const redirected = (['transferDestination', 'refundDestination'] as const).some(cue =>
      cueMatches(clause, cue, destination => gap(request, destination) <= 7
        && instruction(scope, action, destination) && pressured(enclosing(request, destination))))
    const nearby = [scope, ...priorScopes(scope)]
    if (clause.written && nearby.some(context => pretext(context, true))
      && !(['bankReversal', 'bankHelp', 'inPerson', 'optionalReturn'] as const)
        .some(cue => nearby.some(context => has(context.clause, cue)))) return true
    if (redirected) return nearby.some(context => pretext(context, false))
    return (complaint(scope, request) || !!upcoming && complaint(upcoming)
      || (!near(clause, request, 'bankReversal', 9)
        && (cueMatches(clause, 'repaymentUrgency', time => gap(request, time) <= 6 && direct(scope, time, time))
          || !!upcoming && cueMatches(upcoming.clause, 'repaymentUrgency', time =>
            time.start === 0 && time.end === upcoming.clause.wordCount && direct(upcoming, time, time)))))
      && nearby.some(context => pretext(context, true))
  }
  return pair(clause, 'transfer', 'returnDirection', 7, requested)
    || cueMatches(clause, 'returnPayment', action => requested(action, action))
}

function serviceShutoff(scope: Scope, check: (action: Span, service: Span) => boolean = () => true): boolean {
  const { clause, previous, next } = scope
  const actionableNotice = (context: Scope) => {
    const { clause: notice } = context
    return spans(notice, 'servicePayment').some(payment => instruction(context, payment, payment))
      || pair(notice, 'callback', 'callbackNumber', 6, (action, number) =>
        instruction(context, action, number), false)
      || threaten(context, false) || linkRequest(context) || requestCredential(context)
  }
  const routineNotice = (action: Span) => {
    if (spans(clause, 'completedShutoff').some(completed => overlaps(action, completed))
      && near(clause, action, 'requestedChange', 7) && !near(clause, action, 'futureRestriction', 4)) return true
    if (!near(clause, action, 'planExpiry', 7) && ![clause, previous, next].some(part => has(part, 'maintenance'))) return false
    return !actionableNotice(scope)
      && !(previous && actionableNotice({ clause: previous, next: clause, afterComma: false }))
      && !(next && actionableNotice({ clause: next, previous: clause, afterComma: false }))
  }
  return pair(clause, 'shutoff', 'service', 8, (action, service) =>
    check(action, service) && direct(scope, action, service) && !routineNotice(action))
}

function telecomCutoff(context: Scope, targetedAbuse: boolean): boolean {
  const { clause } = context
  return !has(clause, 'maintenance') && pair(clause, 'shutoff', 'telecomLine', 10, (action, line) =>
    (targetedAbuse || near(clause, line, 'target', 4)) && !near(clause, action, 'pastShutoff', 0)
    && direct(context, action, line))
}

function telecomRegulator(context: Scope): boolean {
  return pair(context.clause, 'claim', 'telecomAuthority', 5, (claim, agency) =>
    direct(context, claim, agency))
}

function telecomBlockIvr(scope: Scope): boolean {
  const { clause, previous, earlier, thirdPrevious, afterComma } = scope
  const abuse = (context: Scope) => {
    const { clause: notice } = context
    return cueMatches(notice, 'telecomLine', line => near(notice, line, 'target', 4)
      && (cueMatches(notice, 'telecomAbuse', claim => gap(claim, line) <= 8 && direct(context, claim, line))
        || pair(notice, 'telecomMisuse', 'telecomMessage', 4, (claim, message) =>
          gap(enclosing(claim, message), line) <= 8 && direct(context, claim, line) && direct(context, message, line))))
  }
  const keypad = pair(clause, 'keypadPress', 'keypadDigit', 2, (press, digit) =>
    instruction(scope, press, digit) && (['role', 'ivrContact'] as const).some(cue =>
      cueMatches(clause, cue, contact => gap(enclosing(press, digit), contact) <= 9)
      // English IVRs often lead with a purpose phrase followed by a comma.
      || afterComma && !!previous && cueMatches(previous, cue, contact =>
        previous.wordCount - contact.end <= 4
        && direct({ clause: previous, previous: earlier, next: clause, afterComma: false }, contact, contact))))
  if (!keypad) return false
  const nearby = [scope, ...priorScopes(scope)]
  if (afterComma && thirdPrevious) nearby.push({ clause: thirdPrevious, next: earlier, afterComma: false })
  const targetedAbuse = nearby.some(abuse)
  return (targetedAbuse || nearby.some(telecomRegulator))
    && nearby.some(context => telecomCutoff(context, targetedAbuse))
}

function telecomMisuseCutoff(scope: Scope): boolean {
  if (!telecomCutoff(scope, true)) return false
  const { earlier, thirdPrevious } = scope
  const prior = priorScopes(scope)
  if (thirdPrevious) prior.push({ clause: thirdPrevious, next: earlier, afterComma: false })
  const recent = [scope, ...prior]
  if (!recent.some(telecomRegulator)) return false
  return recent.some(context => {
    const { clause, previous } = context
    const personalLine = (notice: Clause, line: Span) => near(notice, line, 'target', 8)
    return pair(clause, 'subscriberMisuse', 'telecomLine', 10, (misuse, line) =>
      personalLine(clause, line) && direct(context, misuse, line))
      // ASR can split the ID/number and the misuse allegation at a comma.
      || (!!previous && cueMatches(clause, 'subscriberMisuse', misuse => direct(context, misuse, misuse)
        && pair(previous, 'telecomLine', 'identifier', 8, (line, identity) =>
          personalLine(previous, line)
          && direct({ clause: previous, next: clause, afterComma: false }, line, identity))))
  })
}

function applyPressure(scope: Scope): boolean {
  const { clause } = scope
  return (suppliedRoute(scope) && nearbyScopes(scope).some(context => writtenDeadline(context, context === scope)))
    || pair(clause, 'consequential', 'pressure', 6, (action, time) => direct(scope, action, time))
    || pair(clause, 'callback', 'callbackNumber', 4, (action, number) =>
      spans(clause, 'pressure').some(time => gap(enclosing(action, number), time) <= 5
        && !overlaps(action, time) && !overlaps(number, time)) && instruction(scope, action, number),
    )
    || serviceShutoff(scope, (action, service) =>
      near(clause, enclosing(action, service), 'sameDay', 4)
      && !spans(clause, 'pastShutoff').some((past) => overlaps(action, past)),
    )
}

type RuleDefinition = {
  id: string
  category: RuleCategory
  weight: number
  matches: (scope: Scope) => boolean
}

function installRemoteAccess(scope: Scope): boolean {
  const { clause } = scope
  const requested = (action: Span, app: Span) => listenerInstruction(scope, action, app)
  return pair(clause, 'install', 'software', 7, (action, app) => instruction(scope, action, app))
    || pair(clause, 'install', 'remoteTool', 7, requested)
    || pair(clause, 'remoteInstall', 'remoteTool', 3, requested)
    || cueMatches(clause, 'screenShare', share => requested(share, share))
    || (has(scope.previous, 'software') && pair(clause, 'install', 'appReference', 3,
      (action, app) => instruction(scope, action, app)))
}

function refundActionRequest(scope: Scope): boolean {
  const { clause } = scope
  const requested = (action: Span, target: Span) => listenerInstruction(scope, action, target, 2)
  return (installRemoteAccess(scope) || requestCredential(scope)
    || pair(clause, 'appInstall', 'application', 5, requested)
    || pair(clause, 'appInstall', 'url', 6, requested)
    || pair(clause, 'feePayment', 'releaseCharge', 7, requested)
    || pair(clause, 'feePayment', 'fee', 7, requested)
    || cueMatches(clause, 'stayOnLine', stay => requested(stay, stay)))
    && [scope, ...priorScopes(scope)].some(context => hasDirectCue(context, 'refundContext'))
}

export const rules = [
  { id: 'sensitive-information-request', category: 'credentials', weight: 75, matches: scope => requestCredential(scope) },
  { id: 'official-impersonation', category: 'impersonation', weight: 30, matches: claimAuthority },
  {
    id: 'digital-arrest', category: 'threats', weight: 75,
    matches: (scope) => pair(scope.clause, 'digitalArrest', 'target', 7, (action, target) =>
      direct(scope, action, target)),
  },
  { id: 'legal-threat', category: 'threats', weight: 50, matches: scope => threaten(scope) },
  { id: 'account-restriction', category: 'threats', weight: 75, matches: accountRestriction },
  { id: 'video-call-control', category: 'isolation', weight: 40, matches: controlVideo },
  { id: 'secrecy-demand', category: 'isolation', weight: 40, matches: demandSecrecy },
  { id: 'time-pressure', category: 'urgency', weight: 25, matches: applyPressure },
  {
    id: 'remote-access-install', category: 'remote-access', weight: 75,
    matches: (scope) => writtenAppInstall(scope)
      || installRemoteAccess(scope)
      || pair(scope.clause, 'request', 'id', 8, (action, id) =>
        near(scope.clause, id, 'screen', 5) && direct(scope, action, id)),
  },
  { id: 'link-request', category: 'remote-access', weight: 25, matches: linkRequest },
  { id: 'callback-request', category: 'remote-access', weight: 25, matches: callbackRequest },
  { id: 'message-restriction', category: 'threats', weight: 45, matches: writtenRestriction },
  { id: 'financial-action-link', category: 'remote-access', weight: 75, matches: financialActionLink },
  { id: 'message-detail-request', category: 'credentials', weight: 75, matches: messageDetails },
  { id: 'support-callback', category: 'impersonation', weight: 75, matches: supportCallback },
  { id: 'protected-account-transfer', category: 'money-transfer', weight: 75, matches: scope => pushTransfer(scope) },
  { id: 'emergency-transfer', category: 'money-transfer', weight: 75, matches: emergencyTransfer },
  { id: 'payment-to-receive', category: 'money-transfer', weight: 75, matches: paymentToReceive },
  { id: 'gift-code-request', category: 'money-transfer', weight: 75, matches: giftCardRequest },
  { id: 'changed-payment-account', category: 'money-transfer', weight: 75, matches: changedPaymentAccount },
  { id: 'mistaken-payment-return', category: 'money-transfer', weight: 75, matches: mistakenPaymentReturn },
  { id: 'illegal-parcel-claim', category: 'parcel', weight: 75, matches: claimParcel },
  { id: 'failed-delivery-request', category: 'parcel', weight: 75, matches: failedDelivery },
  { id: 'service-shutoff', category: 'service-disruption', weight: 45, matches: scope => serviceShutoff(scope) || indirectVerificationLink(scope) },
  { id: 'telecom-block-ivr', category: 'service-disruption', weight: 75, matches: telecomBlockIvr },
  { id: 'telecom-misuse-cutoff', category: 'service-disruption', weight: 75, matches: telecomMisuseCutoff },
  { id: 'upfront-fee', category: 'advance-fee', weight: 75, matches: demandFee },
  { id: 'refund-action-request', category: 'advance-fee', weight: 25, matches: refundActionRequest },
  { id: 'deceptive-earnings', category: 'advance-fee', weight: 75, matches: deceptiveEarnings },
  { id: 'suspicious-loan-offer', category: 'advance-fee', weight: 75, matches: suspiciousLoan },
  { id: 'prize-claim-request', category: 'advance-fee', weight: 75, matches: claimPrize },
] as const satisfies readonly RuleDefinition[]

export type RuleId = (typeof rules)[number]['id']
/** Half-open UTF-16 offsets into the original transcript. */
export type RuleHit = { id: RuleId; category: RuleCategory; weight: number; spans?: MatchSpan[]; strongCall?: true }

function strongCallRule(id: RuleId, scopes: Scope[]) {
  if (id === 'digital-arrest') return true
  if (id === 'protected-account-transfer') return scopes.some(scope => pushTransfer(scope, 'explicitProtected'))
  if (id === 'sensitive-information-request') return scopes.some(scope => requestCredential(scope, true))
  return id === 'remote-access-install' && scopes.some(scope =>
    (hasCallBankContext(scope) || (scope.linkedNext && scope.next
      && hasCallBankContext({ clause: scope.next, previous: scope.clause, afterComma: false })))
    && (installRemoteAccess(scope) || writtenAppInstall(scope)))
}

function hasCallBankContext(scope: Scope) {
  return hasDirectCue(scope, 'bankingContext') || hasDirectCue(scope, 'bankingPretext') || hasDirectCue(scope, 'explicitCredential')
}

let graphemes: Intl.Segmenter | undefined

function originalOffsets(text: string) {
  graphemes ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  const offsets: MatchSpan[] = []
  for (const { segment, index } of graphemes.segment(text)) {
    const end = index + segment.length
    const units = normalize(segment).length
    for (let unit = 0; unit < units; unit++) offsets.push({ start: index, end })
  }
  return offsets
}

function scanScopes(transcript: string, classifyCall: boolean, previousSegment?: Clause, written = !classifyCall): Scope[] {
  const normalized = normalize(transcript)
  const separated = normalized
    .replace(urlPattern, match => 'x'.repeat(match.length))
    .replace(/(\d)[,.](?=\d)|(\brs)\.(?=\s*\d)/gu, '$1$2 ')
    .replace(/,\s*(please|sir|कृपया)\s*,/gu, (match, word: string) => word.padStart(match.indexOf(word) + word.length).padEnd(match.length))
    .replace(/,\s*(?=["“‘])/gu, match => ' '.repeat(match.length))
  const delimiter = /[.!?;,।॥\r\n]+|(but|however|so|and now|instead|lekin|magar|isliye|लेकिन|मगर|इसलिए)(?![\p{L}\p{M}\p{N}\p{Pc}])/gu
  const wordEnd = /[\p{L}\p{M}\p{N}\p{Pc}]$/u
  const clauses: { clause: Clause; afterComma: boolean; linked: boolean }[] = []
  let offset = 0
  let afterComma = false
  let linked = false
  function addClause(end: number) {
    if (separated.slice(offset, end).trim()) {
      clauses.push({ clause: scan(normalized.slice(offset, end), offset, classifyCall, written), afterComma, linked })
    }
  }
  for (let match = delimiter.exec(separated); match; match = delimiter.exec(separated)) {
    // A connector must begin outside a word, including a preceding supplementary code point.
    if (match[1] && wordEnd.test(separated.slice(Math.max(0, match.index - 2), match.index))) continue
    addClause(match.index)
    offset = delimiter.lastIndex
    afterComma = match[0] === ','
    linked = classifyCall && ['so', 'isliye', 'इसलिए'].includes(match[0])
  }
  addClause(separated.length)
  return clauses.map((part, index): Scope => ({
    ...part, previous: clauses[index - 1]?.clause, next: clauses[index + 1]?.clause,
    afterNext: clauses[index + 2]?.afterComma ? clauses[index + 2]?.clause : undefined,
    earlier: clauses[index - 2]?.clause, thirdPrevious: clauses[index - 3]?.clause,
    linkedNext: clauses[index + 1]?.linked, live: classifyCall, previousSegment: index === 0 ? previousSegment : undefined,
  }))
}

export function detectRules(transcript: string, includeSpans = false, classifyCall = false): RuleHit[] {
  return collectRules(transcript, scanScopes(transcript, classifyCall), includeSpans, classifyCall)
}

export function detectFallbackCallRules(transcript: string): RuleHit[] {
  return collectRules(transcript, scanScopes(transcript, false, undefined, false), false, false)
}

function writtenCredentialDisclosure(scope: Scope): boolean {
  return messageScopes(scope).some(context => issuedCode(context.clause)) && asksForNoticeCode(scope)
}

function asksForNoticeCode(scope: Scope): boolean {
  const { clause } = scope
  return !has(clause, 'deliveryProof')
    && (['noticeCode', 'code', 'noticeValue', 'noticePronoun'] as const).some(target =>
      pair(clause, 'noticeDisclosure', target, 8, (action, code) =>
        !overlaps(action, code) && listenerInstruction(scope, action, code)))
}

function issuedCode(clause: Clause): boolean {
  return pair(clause, 'noticeCode', 'noticeValue', 5)
}

export function isSelfContainedBankNotice(transcript: string): boolean {
  const normalized = normalize(transcript)
  if (!/\p{Nd}/u.test(normalized)) return false
  const scopes = scanScopes(transcript, false)
  const hasCode = scopes.some(({ clause }) => issuedCode(clause))
  const timedCode = hasCode && scopes.some(({ clause }) => pair(clause, 'noticeValidity', 'amount', 5,
    (validity, duration) => near(clause, enclosing(validity, duration), 'deadlineUnit', 3)
      || /^:\p{Nd}{2}/u.test(normalized.slice(clause.offsets[duration.end - 1]!.end))))
  const transaction = scopes.some(({ clause }) => pair(clause, 'noticeTransaction', 'amount', 6)
    || has(clause, 'account') && pair(clause, 'noticeDebit', 'amount', 6))
    && scopes.some(scope => hasDirectCue(scope, 'knownContact'))
  if (!timedCode && !transaction) return false
  return !scopes.some(scope => suppliedRoute(scope) || hasCode && asksForNoticeCode(scope)
    || (['callback', 'messageCallback'] as const).some(cue => pair(scope.clause, cue, 'phoneNumber', 10,
      (call, number) => listenerInstruction(scope, call, number))))
}

const noticeDomain = /(?:[a-z][a-z\d+.-]*:\/\/|www\.)|\b(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}\b/iu
const noticePhone = /(?:\d[ .()-]*){8,}\d/u
const noticeReference = /(?:\b(?:ref(?:erence)?|receipt|transaction|booking)\s*(?:no\.?|number|id|#|:)\s*[a-z\d-]*\d|(?:[*x•]{2,}|\bending(?: in)?)\s*\d{2,6}\b)/iu

export function isSelfContainedNotice(transcript: string): boolean {
  const normalized = normalize(transcript)
  if (noticeDomain.test(normalized) || noticePhone.test(normalized.replace(/[०-९]/gu, digit =>
    String(digit.charCodeAt(0) - 0x966)))) return false
  const scopes = scanScopes(transcript, false)
  const marked = noticeReference.test(normalized)
    || scopes.some(({ clause }) => has(clause, 'noticeStatus') || has(clause, 'noticeInfo'))
    || isSelfContainedBankNotice(transcript)
  return marked && !scopes.some(scope => {
    const { clause } = scope
    const requested = (action: Span, object: Span) => listenerInstruction(scope, action, object)
      && !spans(clause, 'noticeStatus').some(status => status.start <= action.start && status.end > action.end)
    return suppliedRoute(scope) || asksForNoticeCode(scope) || requestCredential(scope)
      || (['credential', 'paymentPin', 'noticeDocument'] as const).some(cue =>
        (['noticeDisclosure', 'detailsSubmit'] as const).some(action => pair(clause, action, cue, 8, requested)))
      || (['fee', 'amount', 'account', 'recipientMarker'] as const).some(cue =>
        (['feePayment', 'transfer', 'servicePayment'] as const).some(action => pair(clause, action, cue, 8, requested)))
      || pair(clause, 'noticeFeePurpose', 'fee', 4, (purpose, fee) =>
        requested(purpose, fee) && !spans(clause, 'negation').some(no =>
          no.end <= fee.start && fee.start - no.end <= 5
          && spans(clause, 'noticeNegativeList').some(join => no.end <= join.start && join.end === fee.start)))
      || (['noticeContact', 'noticeInstall', 'screenShare', 'enforcementNotice', 'noticePenalty'] as const).some(cue =>
        cueMatches(clause, cue, point => requested(point, point)))
      || (['account', 'restrictedAsset', 'service', 'onlineBanking'] as const).some(asset =>
        (['writtenRestriction', 'shutoff'] as const).some(cue =>
          pair(clause, cue, asset, 10, (action, object) => direct(scope, action, object)
            && near(clause, action, 'futureRestriction', 6))))
      || pair(clause, 'paymentUltimatum', 'consequential', 7, (condition, outcome) => direct(scope, outcome, condition))
  })
}

export function inspectLiveRules(transcript: string, previous = '') {
  const preceding = previous ? scanScopes(previous, true).pop()?.clause : undefined
  const scopes = scanScopes(transcript, true, preceding)
  const detected = collectRules(transcript, scopes, false, true)
  const first = scopes[0]?.clause
  if (preceding?.wordCount && first?.wordCount && !/[.!?;।॥]\s*$/u.test(previous) && !openQuote(preceding)) {
    const tail = normalize(previous).slice(preceding.offsets[Math.max(0, preceding.wordCount - 8)]!.start)
    const head = normalize(transcript).slice(first.offsets[0]?.start, first.offsets[Math.min(7, first.wordCount - 1)]?.end)
    const clause = scan(tail + ' ' + head, 0, true)
    const scope: Scope = { clause, previous: preceding, afterComma: false, live: true }
    for (const { id, category, weight, matches } of rules) {
      if (!splitRequestRules.has(id) || detected.some(hit => hit.id === id)) continue
      clause.evidence.length = 0
      if (!matches(scope)) continue
      if (clause.evidence.some(point => clause.offsets[point.start]!.start < tail.length)
        && clause.evidence.some(point => clause.offsets[point.end - 1]!.end > tail.length)) {
        detected.push({ id, category, weight })
      }
    }
  }
  return {
    rules: detected,
    advice: scopes.some(scope => protective(scope.clause) && !demandSecrecy(scope)),
    reported: openQuote(preceding) || scopes.some(({ clause }) =>
      has(clause, 'quoteFrame') || has(clause, 'correctionFrame') || has(clause, 'reported') || has(clause, 'menuExample')),
    negation: scopes.some(({ clause }) => has(clause, 'negation') || has(clause, 'terminalDenial')),
  }
}

const splitRequestRules = new Set<RuleId>([
  'sensitive-information-request', 'legal-threat', 'secrecy-demand', 'remote-access-install',
  'link-request', 'protected-account-transfer', 'upfront-fee',
])

function collectRules(transcript: string, scopes: Scope[], includeSpans: boolean, classifyCall: boolean): RuleHit[] {
  const hits: RuleHit[] = []
  const original = includeSpans ? originalOffsets(transcript) : undefined
  for (const { id, category, weight, matches } of rules) {
    if (!original) {
      if (scopes.some(scope => matches(scope))) hits.push({ id, category, weight,
        ...(classifyCall && strongCallRule(id, scopes) && { strongCall: true }) })
      continue
    }
    const matched = new Map<number, MatchSpan>()
    let fired = false
    for (const scope of scopes) {
      const nearby = [scope.clause, scope.previous, scope.next, scope.earlier, scope.thirdPrevious]
      for (const clause of nearby) if (clause) clause.evidence.length = 0
      if (!matches(scope)) continue
      fired = true
      for (const clause of nearby) {
        if (!clause) continue
        for (const point of clause.evidence) {
          const start = original[clause.offsets[point.start]!.start]?.start
          const end = original[clause.offsets[point.end - 1]!.end - 1]?.end
          if (start !== undefined && end !== undefined && end > (matched.get(start)?.end ?? start)) {
            matched.set(start, { start, end })
          }
        }
      }
    }
    if (fired) hits.push({ id, category, weight, spans: [...matched.values()].sort((a, b) => a.start - b.start) })
  }
  return hits
}
