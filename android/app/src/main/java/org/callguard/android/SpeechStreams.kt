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
        val changed = stream.receive(text, final, chunkAt)
        if (cloudEnabled && final && text.isNotBlank() && chunkAt > 0) {
            val segment = SpeechInput(text.trim(), chunkAt)
            cloudFinals = (cloudFinals.filter { maxOf(heardAt, chunkAt) - it.chunkAt <= SILENCE_MS } + segment).distinct()
        }
        val snippet = text.trim().takeLast(2_400)
        val window = if (language == primary && snippet.isNotEmpty() && chunkAt > 0)
            SpeechInput(snippet, chunkAt, partialTime) else null
        val finalized = final && window != null && window != latestFinal
        if (!changed && !finalized) return false
        if (language != primary) alternateWindow = snippet.takeIf { it.isNotEmpty() && chunkAt > 0 }
            ?.let { SpeechInput(it, chunkAt, partialTime) }
        if (finalized && window != null) {
            latestFinal = window
            recentFinals = (recentFinals + window).takeLast(3)
        }
        if (window != null) latestWindow = window
        if (text.isNotBlank() && chunkAt > 0) changedAt[language] = chunkAt
        if (partialTime == null || text.isBlank()) partialAt.remove(language) else partialAt[language] = partialTime
        revision++
        if (text.isNotBlank()) heardAt = maxOf(heardAt, chunkAt)
        return true
    }

    fun drop(language: CallLanguage) {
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
