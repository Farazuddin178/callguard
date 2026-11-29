package org.callguard.android

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import java.io.File

private const val ACTION_EVAL_CLIP = "org.callguard.android.debug.EVAL_CLIP"
private const val TAG = "CallGuard"

class EvalClipReceiver : BroadcastReceiver() {
    @Suppress("DEPRECATION") // Inspect the actual extra types on all supported Android versions.
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_EVAL_CLIP) return
        val extras = runCatching {
            val values = intent.extras
            EvalClipRequest.parse(values?.get("file"), values?.get("lang"),
                if (values?.containsKey("max_seconds") == true) values.get("max_seconds") else DEFAULT_EVAL_SECONDS,
                if (values?.containsKey("continue_after_red") == true) values.get("continue_after_red") else false)
        }.getOrNull()
        if (extras == null) {
            reject(EvalClipMetrics(null, null), "INVALID_EXTRAS")
            return
        }
        val metrics = EvalClipMetrics(extras.fileId, extras.language)
        val file = extras.resolveFile(context.filesDir)
        if (file == null) {
            reject(metrics, "FILE_UNAVAILABLE")
            return
        }
        val clip = DebugPracticeClip(file, extras, metrics)
        if (CallGuardAccessibilityService.instance?.evaluateClip(clip) != true) {
            clip.finished(null, 0, PracticeFailure.START_UNAVAILABLE)
        }
    }
}

private fun reject(metrics: EvalClipMetrics, errorId: String) {
    Log.d(TAG, "eval_error file=${metrics.fileId} reason=$errorId")
    Log.d(TAG, metrics.resultLine(null, 0, failed = true))
}

private class DebugPracticeClip(
    override val file: File,
    request: EvalClipRequest,
    private val metrics: EvalClipMetrics,
) : PracticeClip {
    override val language = request.language
    override val maxPlaybackMs = request.maxSeconds * 1_000L
    override val continueAfterRed = request.continueAfterRed
    private var completed = false

    override fun playbackStarted(at: Long, durationMs: Int) {
        metrics.playbackStarted(at, durationMs)
        Log.d(TAG, "eval_playback file=${metrics.fileId} clip_ms=$durationMs")
    }

    override fun scored(at: Long, risk: Risk) = metrics.scored(at, risk)

    override fun counts(counts: SpeechCounts) = metrics.counts(counts)

    override fun finished(engine: RecognitionEngine?, playedMs: Int, failure: PracticeFailure?) {
        if (completed) return
        completed = true
        if (failure != null) Log.d(TAG, "eval_error file=${metrics.fileId} reason=${failure.name}")
        Log.d(TAG, metrics.resultLine(engine, playedMs, failed = failure != null))
    }
}
