package org.callguard.android

import android.util.Log

internal object GuardDiagnostics {
    fun state(overlay: Overlay) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "state=${overlay.name}")
    }

    fun streams(count: Int) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "active_recognizers=$count")
    }

    fun microphone(active: Boolean) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "microphone_active=${if (active) 1 else 0}")
    }

    fun engine(engine: RecognitionEngine) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "engine=${engine.name}")
    }

    fun speechRecognizerError(error: PlatformSpeechError) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "speech_recognizer_error=${error.code}" +
            " retryable=${if (error.retryable) 1 else 0}")
    }

    fun platformFallback(reason: PlatformFallback, cause: PlatformFallback = reason, error: Int? = null) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "platform_fallback=${reason.name} cause=${cause.name}" +
            (error?.let { " speech_recognizer_error=$it" } ?: ""))
    }

    fun semanticInference(milliseconds: Long) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "semantic_inference_ms=$milliseconds")
    }

    fun speechCounts(windowMs: Long, counts: SpeechCounts) {
        if (BuildConfig.DEBUG) Log.d("CallGuard",
            "speech_window_ms=$windowMs partials=${counts.partials} segments=${counts.segments}")
    }

    fun rates(language: CallLanguage?, rates: DecodeRates) {
        if (BuildConfig.DEBUG) {
            Log.d("CallGuard", "audio_peak=${rates.peak} clipped_chunks=${rates.clippedChunks}" +
                (language?.let { " rtf_${it.tag}_x1000=${rates.primary}" } ?: "") +
                (rates.english?.let { " rtf_en_x1000=$it" } ?: "") + " rtf_pipeline_x1000=${rates.total}")
        }
    }

    fun risk(result: Risk) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "risk=${result.score} level=${result.level.name}" +
            " rule_ids=${result.rules.joinToString(",") { it.id }}")
    }

    fun alert(milliseconds: Long, partialMs: Long?) {
        if (BuildConfig.DEBUG) Log.d("CallGuard", "chunk_to_alert_ms=$milliseconds" +
            (partialMs?.let { " partial_to_alert_ms=$it" } ?: ""))
    }
}
