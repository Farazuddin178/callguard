package org.callguard.android

import java.io.File

internal const val DEFAULT_EVAL_SECONDS = 180
internal const val MAX_EVAL_SECONDS = 3600
private val FILE_ID = Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,127}")

internal fun evalFileId(value: Any?): String? = (value as? String)?.takeIf {
    ".." !in it && FILE_ID.matches(it)
}

internal fun evalLanguage(value: Any?): CallLanguage? = CallLanguage.entries.firstOrNull { it.tag == value }

internal class EvalClipRequest private constructor(
    val fileId: String,
    val language: CallLanguage,
    val maxSeconds: Int,
    val continueAfterRed: Boolean,
) {
    fun resolveFile(filesDir: File): File? = runCatching {
        val folder = File(filesDir.canonicalFile, "eval")
        if (folder.canonicalFile != folder) return@runCatching null
        val candidate = File(folder, fileId)
        candidate.takeIf { it.canonicalFile == it && it.isFile && it.canRead() }
    }.getOrNull()

    companion object {
        fun parse(
            file: Any?,
            lang: Any?,
            maxSeconds: Any? = DEFAULT_EVAL_SECONDS,
            continueAfterRed: Any? = false,
        ): EvalClipRequest? {
            val fileId = evalFileId(file) ?: return null
            val language = evalLanguage(lang) ?: return null
            if (maxSeconds !is Int || maxSeconds !in 1..MAX_EVAL_SECONDS || continueAfterRed !is Boolean) return null
            return EvalClipRequest(fileId, language, maxSeconds, continueAfterRed)
        }
    }
}

private enum class EvalOutcome { RED, CAREFUL, SAFE, ERROR }

internal class EvalClipMetrics(file: String?, private val language: CallLanguage?) {
    val fileId = evalFileId(file) ?: "INVALID"
    private val ruleId = Regex("[a-z][a-z0-9-]{0,63}")
    private val rules = linkedSetOf<String>()
    private var startedAt: Long? = null
    private var clipMs = 0
    private var firstCarefulMs = -1L
    private var firstRedMs = -1L
    private var maxRisk = 0
    private var level = RiskLevel.SAFE
    private var partials = 0
    private var segments = 0
    private var clippedChunks = 0

    fun playbackStarted(at: Long, durationMs: Int) {
        startedAt = at
        clipMs = durationMs
    }

    fun scored(at: Long, risk: Risk) {
        val start = startedAt ?: return
        val elapsed = (at - start).coerceAtLeast(0)
        if (risk.level == RiskLevel.CAREFUL && level == RiskLevel.SAFE) firstCarefulMs = elapsed
        if (risk.level == RiskLevel.SCAM_LIKELY && firstRedMs < 0) firstRedMs = elapsed
        if (risk.level > level) level = risk.level
        maxRisk = maxOf(maxRisk, risk.score)
        rules.addAll(risk.rules.map { it.id }.filter(ruleId::matches))
    }

    fun counts(counts: SpeechCounts) {
        partials += counts.partials
        segments += counts.segments
        clippedChunks += counts.clippedChunks
    }

    fun resultLine(engine: RecognitionEngine?, playedMs: Int, failed: Boolean): String {
        val outcome = when {
            failed -> EvalOutcome.ERROR
            level == RiskLevel.SCAM_LIKELY -> EvalOutcome.RED
            level == RiskLevel.CAREFUL -> EvalOutcome.CAREFUL
            else -> EvalOutcome.SAFE
        }
        return "eval_result file=$fileId lang=${language?.tag ?: "NONE"} engine=${engine?.name ?: "NONE"} " +
            "clip_ms=$clipMs played_ms=$playedMs first_careful_ms=$firstCarefulMs first_red_ms=$firstRedMs " +
            "max_risk=$maxRisk level=${level.name} rule_ids=${rules.joinToString(",")} " +
            "partials=$partials segments=$segments clipped_chunks=$clippedChunks outcome=${outcome.name}"
    }
}
