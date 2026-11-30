export type CloudLanguage = 'en' | 'hi'
export const CLOUD_TEXT_LIMIT = 2000
export const CLOUD_TIMEOUT = 8000
export const CLOUD_CONFIDENCE = 0.85

const singleDigits = [
  '[0-9०-९]',
  'zero oh one two three four five six seven eight nine',
  'shunya sunya ek do teen char chaar paanch panch chhe chah chheh chhah che saat aath nau nou',
  'शून्य ज़ीरो जीरो एक दो तीन चार पांच पाँच छह छः छे सात आठ नौ',
].join(' ').replaceAll(' ', '|')
const repeat = 'double|triple|डबल|ट्रिपल'
const numberToken = [
  '[0-9०-९]+', singleDigits, repeat,
  'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen',
  'twenty thirty forty fifty sixty seventy eighty ninety hundred thousand lakh crore',
  'das dus gyarah gyara gyaarah barah baarah terah chaudah pandrah solah satrah atharah attharah unnis unnees bees',
  'tees chalis chaalis pachas pachaas saath sattar assi nabbe sau hazaar hazar',
  'दस ग्यारह बारह तेरह चौदह पंद्रह पन्द्रह सोलह सत्रह अठारह उन्नीस बीस',
  'इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस',
  'इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस',
  'इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास',
  'इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ',
  'इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर',
  'इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी अस्सी',
  'इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे',
  'इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे सौ हज़ार हजार लाख करोड़',
].join(' ').replaceAll(' ', '|')
const gap = String.raw`[\s\p{Z}\p{Pd},]+`
const separator = `${gap}(?:(?:and|aur|और)${gap})?`
const wordChar = String.raw`[\p{L}\p{M}\p{N}_]`
const digitRun = String.raw`[0-9०-९](?:[\s\p{Z}\p{Pd}]*[0-9०-९]){2,}`
const wholeNumber = `(?:${numberToken})(?!${wordChar})`
const spokenRun = `${wholeNumber}(?:${separator}${wholeNumber}){2,}`
// A repetition instruction is digit dictation even when written as two tokens.
const repeatedDigit = `(?:${repeat})${gap}(?:${singleDigits})`
const numbers = new RegExp(
  String.raw`\[link: [a-z\d.-]+\]|(?<!${wordChar})(?:${spokenRun}|${repeatedDigit})(?!${wordChar})|${digitRun}`, 'giu',
)

export function redactCallText(text: string) {
  return text
    .replace(/\[link: [a-z\d.-]+\]|\b(?:[a-z][a-z\d+.-]*:\/\/|(?:mailto|tel|sms|upi):|www\.)[^\s<>"]+|(?<![@\w.])(?:\/\/)?(?:[\p{L}\p{M}\d-]+\.)+[\p{L}\p{M}\d-]{2,}[/:?#][^\s<>"]*/giu, value => {
      if (value.startsWith('[link: ')) return /\d{3}/.test(value) ? '[link]' : value
      try {
        const url = /^(?:[a-z][a-z\d+.-]*:\/\/|(?:mailto|tel|sms|upi):)/i.test(value)
          ? value : 'https://' + value.replace(/^\/\//, '')
        const host = new URL(url).hostname.toLowerCase()
        return /^[a-z\d.-]+$/i.test(host) && !/\d{3}/.test(host) ? '[link: ' + host + ']' : '[link]'
      } catch {
        return '[link]'
      }
    })
    .replace(/[\p{L}\p{M}\p{N}._%+-]+@[\p{L}\p{M}\p{N}.-]+/gu, value => value.replace(/\.+$/, '').split('@')[1]?.includes('.') ? '[email]' : '[upi]')
    .replace(/\b[A-Z]{5}[ \t-]*[0-9०-९]{4}[ \t-]*[A-Z]\b/gi, '[number]')
    .replace(numbers, value => value.startsWith('[link: ') ? value : '[number]')
}

export function cloudExcerpt(text: string) {
  const redacted = redactCallText(text).trim()
  if (redacted.length <= CLOUD_TEXT_LIMIT) return redacted
  return redacted.slice(-CLOUD_TEXT_LIMIT).replace(/^[^\s[]*\] ?/, '').replace(/^[\uDC00-\uDFFF]/, '')
}
