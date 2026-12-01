package org.callguard.android

import java.io.File

internal interface PracticeClip {
    val file: File
    val language: CallLanguage
    val maxPlaybackMs: Long
    val continueAfterRed: Boolean

    fun playbackStarted(at: Long, durationMs: Int)
    fun scored(at: Long, risk: Risk)
    fun counts(counts: SpeechCounts)
    fun finished(engine: RecognitionEngine?, playedMs: Int, failure: PracticeFailure?)
}

internal enum class PracticeFailure {
    START_UNAVAILABLE, SPEECH_SETUP_REQUIRED, CAPTURE_FAILED, OVERLAY_FAILED, PLAYBACK_UNSUPPORTED_OR_UNREADABLE, INTERRUPTED,
}
