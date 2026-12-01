package org.callguard.android

internal fun CallLanguage.requestedModels(): List<CallLanguage> =
    if (this == CallLanguage.EN) listOf(this) else listOf(this, CallLanguage.EN)

internal data class HearingStatus(
    val active: List<CallLanguage>,
    val missing: List<CallLanguage>,
    val englishPaused: Boolean = false,
)

internal fun hearingStatus(
    selected: CallLanguage,
    installed: Set<CallLanguage>,
    active: List<CallLanguage>,
): HearingStatus = HearingStatus(active, selected.requestedModels() - installed,
    selected != CallLanguage.EN && CallLanguage.EN in installed && CallLanguage.EN !in active)

internal data class SpeechInput(val text: String, val chunkAt: Long, val partialAt: Long? = null)
internal data class StreamText(val language: CallLanguage, val input: SpeechInput)

private const val PARTIAL_COMMIT_MS = 7_000L
private const val PARTIAL_COMMIT_WORDS = 24

/** Follow cumulative hypotheses while leaving their unstable tail in the preview. */
private class StreamingUtterance {
    private var previous = emptyList<String>()
    private var committed = 0
    private var waitingSince = 0L

    fun receive(text: String, final: Boolean, at: Long): Pair<String, String> {
        val words = text.trim().split(wordSpace).filter { it.isNotEmpty() }
        if (words.isEmpty() || final) {
            val remainder = words.drop(frontier(words, final)).joinToString(" ")
            clear()
            return remainder to ""
        }
        if (waitingSince == 0L) waitingSince = at
        val start = frontier(words)
        val compared = minOf(words.size, previous.size)
        val common = (0 until compared).firstOrNull { !sameWord(words[it], previous[it]) } ?: compared
        val end = minOf(common, words.size - 2)
        val stable = if (end - start >= PARTIAL_COMMIT_WORDS ||
            end > start && at - waitingSince >= PARTIAL_COMMIT_MS) {
            words.subList(start, end).joinToString(" ").also { waitingSince = at }
        } else ""
        committed = if (stable.isEmpty()) start else end
        previous = words
        return stable to words.drop(committed).joinToString(" ")
    }

    fun clear() {
        previous = emptyList()
        committed = 0
        waitingSince = 0
    }

    private fun frontier(words: List<String>, final: Boolean = false): Int {
        if (committed == 0 || words.isEmpty()) return 0
        val anchor = previous.take(committed).takeLast(3)
        // A provider may make a small insertion or deletion before the committed boundary.
        val end = (maxOf(anchor.size, committed - 8)..minOf(words.size, committed + 8))
            .filter { end -> anchor.indices.all { sameWord(words[end - anchor.size + it], anchor[it]) } }
            .minByOrNull { kotlin.math.abs(it - committed) }
        if (end != null) return end
        if (final && !sameWord(words.first(), previous.first())) {
            // Some providers return the tail as a separate final instead of repeating the hypothesis.
            val overlap = (minOf(anchor.size, words.size) downTo 1).firstOrNull { count ->
                (0 until count).all { sameWord(words[it], anchor[anchor.size - count + it]) }
            }
            if (overlap != null) return overlap
            if (words.size < committed) return 0
        }
        return minOf(committed, words.size)
    }

    private fun sameWord(first: String, second: String): Boolean {
        val trimPunctuation: (Char) -> Boolean = { !it.isLetterOrDigit() && !it.isMark() }
        return first.trim(trimPunctuation).equals(second.trim(trimPunctuation), ignoreCase = true)
    }

    private fun Char.isMark() = when (category) {
        CharCategory.NON_SPACING_MARK, CharCategory.COMBINING_SPACING_MARK, CharCategory.ENCLOSING_MARK -> true
        else -> false
    }
}

internal data class SpeechSnapshot(
    val revision: Long,
    val streams: List<StreamText>,
    val heardAt: Long,
    val latestWindow: SpeechInput? = null,
    val latestFinal: SpeechInput? = null,
    val alternateWindow: SpeechInput? = null,
    val recentFinals: List<SpeechInput> = emptyList(),
    val cloudFinals: List<SpeechInput> = emptyList(),
) {
    fun nextFinal(after: Long, earliestAt: Long?) = recentFinals.firstOrNull {
        it.chunkAt > after && (earliestAt == null || it.chunkAt >= earliestAt)
    }

    fun previousFinals(at: Long, earliestAt: Long?) = recentFinals.filter {
        it.chunkAt < at && at - it.chunkAt <= SILENCE_MS && (earliestAt == null || it.chunkAt >= earliestAt)
    }.takeLast(2)

    fun candidates(): List<SpeechInput> {
        val distinct = streams.map { it.input }.filter { it.text.isNotBlank() }
            .groupBy { it.text }.values.map { copies ->
                copies.minBy { it.chunkAt }.copy(partialAt = copies.mapNotNull { it.partialAt }.minOrNull())
            }
        return if (distinct.size < 2) distinct else distinct + SpeechInput(
            distinct.joinToString("\n") { it.text },
            distinct.maxOf { it.chunkAt },
            distinct.mapNotNull { it.partialAt }.maxOrNull(),
        )
    }
}

/** The capture worker and main thread share this state under the capture lock. */
internal class SpeechStreams(languages: List<CallLanguage>, private var cloudEnabled: Boolean = false) {
    private val primary = languages.firstOrNull()
    private val streams = languages.associateWith { SpeechWindow() }.toMutableMap()
    private val utterances = languages.associateWith { StreamingUtterance() }.toMutableMap()
    private val changedAt = mutableMapOf<CallLanguage, Long>()
    private val partialAt = mutableMapOf<CallLanguage, Long>()
    private var revision = 0L
    private var heardAt = 0L
    private var latestWindow: SpeechInput? = null
    private var latestFinal: SpeechInput? = null
    private var alternateWindow: SpeechInput? = null
    private var recentFinals = emptyList<SpeechInput>()
    private var cloudFinals = emptyList<SpeechInput>()

    fun receive(language: CallLanguage, text: String, final: Boolean, chunkAt: Long, partialTime: Long? = null): Boolean {
        val stream = streams[language] ?: return false
        val (committed, preview) = utterances.getValue(language).receive(text, final, chunkAt)
        val changed = if (final) stream.receive(committed, true, chunkAt) else {
            val advanced = committed.isNotEmpty() && stream.receive(committed, true, chunkAt)
            stream.receive(preview, false, chunkAt) || advanced
        }
        if (cloudEnabled && final && text.isNotBlank() && chunkAt > 0) {
            val segment = SpeechInput(text.trim(), chunkAt)
            cloudFinals = (cloudFinals.filter { maxOf(heardAt, chunkAt) - it.chunkAt <= SILENCE_MS } + segment).distinct()
        }
        val snippet = (if (final) committed else preview).takeLast(2_400)
        val window = if (language == primary && snippet.isNotEmpty() && chunkAt > 0)
            SpeechInput(snippet, chunkAt, partialTime) else null
        val segment = if (language == primary && committed.isNotEmpty() && chunkAt > 0)
            SpeechInput(committed.takeLast(2_400), chunkAt, partialTime).let { input ->
                val last = latestFinal
                if (last == null || input == last || chunkAt > last.chunkAt) input
                else input.copy(chunkAt = last.chunkAt + 1)
            } else null
        val finalized = segment != null && segment != latestFinal
        if (!changed && !finalized) return false
        if (language != primary) alternateWindow = snippet.takeIf { it.isNotEmpty() && chunkAt > 0 }
            ?.let { SpeechInput(it, chunkAt, partialTime) }
        if (finalized) {
            latestFinal = segment
            recentFinals = (recentFinals + segment).takeLast(3)
        }
        if (language == primary) latestWindow = window
        if (text.isNotBlank() && chunkAt > 0) changedAt[language] = chunkAt
        if (partialTime == null || text.isBlank()) partialAt.remove(language) else partialAt[language] = partialTime
        revision++
        if (text.isNotBlank()) heardAt = maxOf(heardAt, chunkAt)
        return true
    }

    fun drop(language: CallLanguage) {
        utterances.remove(language)
        streams.remove(language)?.clear()
        changedAt.remove(language)
        partialAt.remove(language)
        if (language == primary) {
            latestWindow = null
            latestFinal = null
            recentFinals = emptyList()
        } else alternateWindow = null
        revision++
    }

    fun snapshot() = SpeechSnapshot(revision, streams.map { (language, stream) ->
        StreamText(language, SpeechInput(stream.text(heardAt), changedAt[language] ?: 0, partialAt[language]))
    }, heardAt, latestWindow, latestFinal, alternateWindow, recentFinals, cloudFinals)

    fun disableCloud() {
        cloudEnabled = false
        cloudFinals = emptyList()
    }

    fun clear() {
        streams.values.forEach { it.clear() }
        utterances.values.forEach { it.clear() }
        changedAt.clear()
        partialAt.clear()
        revision = 0
        heardAt = 0
        latestWindow = null
        latestFinal = null
        alternateWindow = null
        recentFinals = emptyList()
        cloudFinals = emptyList()
    }
}

internal data class PillWords(val language: CallLanguage, val words: String)
private val wordSpace = Regex("[\\s\\p{Z}]+")

internal fun pillWords(microphone: Boolean, streams: List<StreamText>): List<PillWords> {
    if (!microphone) return emptyList()
    return streams.mapNotNull { (language, input) ->
        val words = input.text.takeLast(240).split(wordSpace)
            .filter(String::isNotBlank).takeLast(4).joinToString(" ").takeLast(72)
        words.takeIf(String::isNotBlank)?.let { PillWords(language, it) }
    }
}

internal data class TimedRisk(val risk: Risk, val chunkAt: Long, val partialRuleAt: Long? = null)

internal fun mergeRisks(results: List<TimedRisk>): TimedRisk? {
    val strongest = results.maxByOrNull { it.risk.score } ?: return null
    if (strongest.risk.callEvidence.isNotEmpty()) return strongest.copy(
        partialRuleAt = results.mapNotNull { it.partialRuleAt }.minOrNull())
    val reasons = results.flatMap { it.risk.rules }.distinctBy { it.id }
    val escalated = results.firstOrNull { it.risk.level == strongest.risk.level && it.risk.modelEscalated }?.risk
    return strongest.copy(risk = (escalated ?: strongest.risk).copy(score = strongest.risk.score, rules = reasons),
        partialRuleAt = results.mapNotNull { it.partialRuleAt }.minOrNull())
}

internal data class DecodeRates(
    val primary: Int,
    val english: Int?,
    val total: Int,
    val peak: Int,
    val dropEnglish: Boolean,
    val clippedChunks: Int = 0,
)

/** One second of PCM per window. Two slow dual windows trigger fallback for this session. */
internal class DecodeBudget {
    private var audioNanos = 0L
    private var primaryNanos = 0L
    private var englishNanos = 0L
    private var totalNanos = 0L
    private var peak = 0
    private var slowWindows = 0
    private var clippedChunks = 0

    fun chunk(duration: Long, primary: Long, english: Long?, total: Long, peak: Int): DecodeRates? {
        audioNanos += duration
        primaryNanos += primary
        englishNanos += english ?: 0
        totalNanos += total
        this.peak = maxOf(this.peak, peak)
        if (peak > PCM_LIMIT_THRESHOLD) clippedChunks++
        if (audioNanos < 1_000_000_000L) return null
        fun ratio(nanos: Long) = (nanos * 1000 / audioNanos).toInt()
        val totalRate = ratio(totalNanos)
        slowWindows = if (english != null && totalRate >= 900) slowWindows + 1 else 0
        val rates = DecodeRates(ratio(primaryNanos), english?.let { ratio(englishNanos) },
            totalRate, this.peak, slowWindows >= 2, clippedChunks)
        audioNanos = 0
        primaryNanos = 0
        englishNanos = 0
        totalNanos = 0
        this.peak = 0
        clippedChunks = 0
        return rates
    }
}
