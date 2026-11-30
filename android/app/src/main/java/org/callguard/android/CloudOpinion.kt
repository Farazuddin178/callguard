package org.callguard.android

import org.json.JSONObject
import java.net.IDN
import java.net.URI
import javax.net.ssl.HttpsURLConnection

private val links = Regex("""\[link: [a-z\d.-]+\]|\b(?:[a-z][a-z\d+.-]*://|(?:mailto|tel|sms|upi):|www\.)[^\s<>"]+|(?<![@\w.])(?://)?(?:[\p{L}\p{M}\d-]+\.)+[\p{L}\p{M}\d-]{2,}[/:?#][^\s<>"]*""", RegexOption.IGNORE_CASE)
private val linkScheme = Regex("""^(?:[a-z][a-z\d+.-]*://|(?:mailto|tel|sms|upi):)""", RegexOption.IGNORE_CASE)
private val safeHost = Regex("""[a-z\d.-]+""", RegexOption.IGNORE_CASE)
private val hostDigits = Regex("""\d{3}""")
private val addresses = Regex("""[\p{L}\p{M}\p{N}._%+\-]+@[\p{L}\p{M}\p{N}.-]+""")
private val pan = Regex("""\b[A-Z]{5}[ \t-]*[0-9०-९]{4}[ \t-]*[A-Z]\b""", RegexOption.IGNORE_CASE)
private val singleDigits = listOf(
    "[0-9०-९]",
    "zero oh one two three four five six seven eight nine",
    "shunya sunya ek do teen char chaar paanch panch chhe chah chheh chhah che saat aath nau nou",
    "शून्य ज़ीरो जीरो एक दो तीन चार पांच पाँच छह छः छे सात आठ नौ",
).joinToString(" ").replace(' ', '|')
private const val repeat = "double|triple|डबल|ट्रिपल"
private val numberToken = listOf(
    "[0-9०-९]+", singleDigits, repeat,
    "ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
    "twenty thirty forty fifty sixty seventy eighty ninety hundred thousand lakh crore",
    "das dus gyarah gyara gyaarah barah baarah terah chaudah pandrah solah satrah atharah attharah unnis unnees bees",
    "tees chalis chaalis pachas pachaas saath sattar assi nabbe sau hazaar hazar",
    "दस ग्यारह बारह तेरह चौदह पंद्रह पन्द्रह सोलह सत्रह अठारह उन्नीस बीस",
    "इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस",
    "इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस",
    "इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास",
    "इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ",
    "इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर",
    "इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी अस्सी",
    "इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे",
    "इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे सौ हज़ार हजार लाख करोड़",
).joinToString(" ").replace(' ', '|')
private const val gap = """[\s\p{Z}\p{Pd},]+"""
private const val separator = """${gap}(?:(?:and|aur|और)${gap})?"""
private const val wordChar = """[\p{L}\p{M}\p{N}_]"""
private const val digitRun = """[0-9०-९](?:[\s\p{Z}\p{Pd}]*[0-9०-९]){2,}+"""
private val wholeNumber = """(?:${numberToken})(?!${wordChar})"""
private val spokenRun = """${wholeNumber}(?:${separator}${wholeNumber}){2,}+"""
// A repetition instruction is digit dictation even when written as two tokens.
private val repeatedDigit = """(?:${repeat})${gap}(?:${singleDigits})"""
private val numbers = Regex(
    """\[link: [a-z\d.-]+\]|(?<!${wordChar})(?:${spokenRun}|${repeatedDigit})(?!${wordChar})|${digitRun}""",
    RegexOption.IGNORE_CASE,
)

internal fun redactCallText(text: String): String {
    val hosts = links.replace(text) { match ->
        val url = match.value
        if (url.startsWith("[link: ")) return@replace if (hostDigits.containsMatchIn(url)) "[link]" else url
        val host = runCatching {
            val uri = URI(if (linkScheme.containsMatchIn(url)) url
                else "https://${url.removePrefix("//")}")
            uri.host ?: uri.rawAuthority?.substringAfterLast('@')?.substringBefore(':')?.let(IDN::toASCII)
        }.getOrNull()
        host?.takeIf { safeHost.matches(it) && !hostDigits.containsMatchIn(it) }
            ?.lowercase()?.let { "[link: $it]" } ?: "[link]"
    }
    val withoutAddresses = addresses.replace(hosts) {
        if (it.value.trimEnd('.').substringAfter('@').contains('.')) "[email]" else "[upi]"
    }
    return numbers.replace(pan.replace(withoutAddresses, "[number]")) {
        if (it.value.startsWith("[link: ")) it.value else "[number]"
    }
}

internal fun cloudExcerpt(text: String): String {
    val redacted = redactCallText(text).trim()
    if (redacted.length <= 2000) return redacted
    return redacted.takeLast(2000).replace(Regex("""^[^\s\[]*\] ?"""), "")
        .dropWhile(Char::isLowSurrogate)
}

internal class CloudPolicy {
    private var lastSent: Long? = null
    private var lastRevision = 0L
    private var calls = 0
    private var careful = listOf<Long>()

    fun record(at: Long, level: RiskLevel) {
        if (level == RiskLevel.CAREFUL && careful.lastOrNull() != at) careful = careful + at
        careful = careful.filter { at - it <= SILENCE_MS }.takeLast(2)
    }

    fun take(now: Long, revision: Long, level: RiskLevel, manual: Boolean): Boolean {
        if (calls >= 5 || lastSent?.let { now - it < 30_000 } == true || revision <= lastRevision) return false
        if (!manual && (level != RiskLevel.CAREFUL || careful.count { now - it <= SILENCE_MS } < 2)) return false
        calls++
        lastSent = now
        lastRevision = revision
        return true
    }
}

internal data class CloudAnswer(val verdict: String, val confidence: Double, val reason: String) {
    val escalates get() = verdict == "scam" && confidence >= 0.85
}

internal const val CLOUD_TIMEOUT_MS = 8000

internal class CloudRequest : AutoCloseable {
    private var cancelled = false
    private var connection: HttpsURLConnection? = null

    fun start(text: String, language: CallLanguage, completed: (CloudAnswer?) -> Unit) {
        Thread({
            val answer = runCatching { request(text, language) }.getOrNull()
            completed(answer)
        }, "CallGuard cloud opinion").start()
    }

    private fun request(text: String, language: CallLanguage): CloudAnswer? {
        val http = URI("https://callguard-six.vercel.app/api/ask-ai").toURL().openConnection() as HttpsURLConnection
        synchronized(this) {
            if (cancelled) return null
            connection = http
        }
        try {
            http.requestMethod = "POST"
            http.instanceFollowRedirects = false
            http.useCaches = false
            http.connectTimeout = CLOUD_TIMEOUT_MS
            http.readTimeout = CLOUD_TIMEOUT_MS
            http.setRequestProperty("X-CallGuard-App", "android")
            http.setRequestProperty("Content-Type", "application/json")
            val body = JSONObject().put("text", text).put("lang", language.tag).toString().toByteArray()
            http.doOutput = true
            http.setFixedLengthStreamingMode(body.size)
            http.outputStream.use { it.write(body) }
            if (http.responseCode != 200) return null
            val bytes = http.inputStream.use { input ->
                val buffer = ByteArray(8193)
                var size = 0
                while (size < buffer.size) {
                    val count = input.read(buffer, size, buffer.size - size)
                    if (count < 0) break
                    size += count
                }
                if (size == buffer.size) return null
                buffer.decodeToString(endIndex = size)
            }
            val reply = JSONObject(bytes)
            val verdict = reply.getString("verdict")
            val confidence = reply.getDouble("confidence")
            val reason = reply.getString("reason_${language.tag}").trim()
            if (verdict !in setOf("scam", "unsure", "genuine") || confidence !in 0.0..1.0 ||
                reason.isBlank() || reason.length > 180 || redactCallText(reason) != reason) return null
            return CloudAnswer(verdict, confidence, reason)
        } finally {
            synchronized(this) { connection = null }
            http.disconnect()
        }
    }

    override fun close() {
        val http = synchronized(this) {
            cancelled = true
            connection.also { connection = null }
        }
        if (http != null) Thread({ runCatching { http.disconnect() } }, "CallGuard cloud cancel").start()
    }
}
