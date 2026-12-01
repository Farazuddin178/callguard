package org.callguard.android

import android.speech.SpeechRecognizer
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock
import kotlin.math.abs

internal const val SPEECH_RATE = 16_000
internal const val PCM_CHUNK_SAMPLES = 1_600
internal const val PCM_LIMIT_THRESHOLD = 28_000
internal const val MIN_EXTERNAL_AUDIO_SDK = 33
private const val PCM_NOISE_FLOOR = 200L

/** Track AC RMS above the noise floor, ignoring a constant input offset. */
internal class PcmActivity {
    var lastAt = 0L
        private set

    fun receive(samples: ShortArray, count: Int, at: Long) {
        var sum = 0L
        var squares = 0L
        for (index in 0 until count) {
            val sample = samples[index].toLong()
            sum += sample
            squares += sample * sample
        }
        if (squares * count - sum * sum > PCM_NOISE_FLOOR * PCM_NOISE_FLOOR * count * count) lastAt = at
    }

    fun clear() {
        lastAt = 0
    }
}

internal enum class RecognitionEngine { ANDROID_ON_DEVICE, VOSK_DUAL, VOSK_SINGLE }
internal enum class OfflineModel { CHECKING, INSTALLED, DOWNLOADABLE, PENDING, UNAVAILABLE, ERROR }

internal enum class PlatformFallback {
    CREATION_FAILED, PIPE_OPEN_FAILED, PIPE_WRITE_FAILED, PIPE_READ_FAILED, PIPE_STALLED,
    START_FAILED, SESSION_ENDED, PROVIDER_ERROR, RETRIES_EXHAUSTED, CAPTURE_FAILED, TEXT_STALLED,
}

/** A reader that accepts PCM can still stop producing hypotheses. */
internal class RecognitionProgress {
    private var lastText = ""
    private var activeSince = 0L

    fun heard(text: String, final: Boolean) {
        val words = text.trim()
        if (words.isNotEmpty() && (final || words != lastText)) {
            lastText = if (final) "" else words
            activeSince = 0
        }
    }

    fun stalled(now: Long, activityAt: Long, firstAudioAt: Long): Boolean {
        if (activityAt < firstAudioAt || now - activityAt > 1_000) {
            activeSince = 0
            return false
        }
        if (activeSince == 0L) activeSince = activityAt
        return activityAt - activeSince >= 10_000
    }
}

internal data class PlatformSpeechError(val code: Int, val retryable: Boolean)

internal fun platformSpeechError(code: Int) = PlatformSpeechError(code, retryable = when (code) {
    SpeechRecognizer.ERROR_AUDIO, SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT,
    SpeechRecognizer.ERROR_RECOGNIZER_BUSY, SpeechRecognizer.ERROR_SERVER,
    SpeechRecognizer.ERROR_SERVER_DISCONNECTED, SpeechRecognizer.ERROR_TOO_MANY_REQUESTS -> true
    else -> false
})

internal fun exhaustedFallback(reason: PlatformFallback, retryable: Boolean): PlatformFallback =
    if (retryable) PlatformFallback.RETRIES_EXHAUSTED else reason

internal val CallLanguage.indianTag get() = "$tag-IN"

internal fun modelStatus(language: CallLanguage, installed: List<String>, pending: List<String>,
    supported: List<String>): OfflineModel {
    fun List<String>.containsLocale() = any {
        it.equals(language.tag, ignoreCase = true) || it.replace('_', '-').equals(language.indianTag, ignoreCase = true)
    }
    return when {
        installed.containsLocale() -> OfflineModel.INSTALLED
        pending.containsLocale() -> OfflineModel.PENDING
        supported.containsLocale() -> OfflineModel.DOWNLOADABLE
        else -> OfflineModel.UNAVAILABLE
    }
}

internal fun engineOrder(sdk: Int, platformModel: OfflineModel, voskModels: Int): List<RecognitionEngine> =
    buildList {
        if (sdk >= MIN_EXTERNAL_AUDIO_SDK && platformModel == OfflineModel.INSTALLED) {
            add(RecognitionEngine.ANDROID_ON_DEVICE)
        }
        if (voskModels > 1) add(RecognitionEngine.VOSK_DUAL)
        if (voskModels > 0) add(RecognitionEngine.VOSK_SINGLE)
    }

/** Consecutive short or failed sessions get bounded back-off. A healthy segment resets it. */
internal class RecognitionRestarts {
    private var failures = 0
    private var active = true

    fun recognizedFinal() {
        failures = 0
    }

    fun nextDelay(retryable: Boolean, healthyEnd: Boolean = false): Long? {
        if (!active) return null
        if (!retryable || !healthyEnd && failures == 3) {
            close()
            return null
        }
        if (healthyEnd) {
            failures = 0
            return 200
        }
        val delay = 250L shl failures
        failures++
        return delay
    }

    fun close() {
        active = false
    }
}

/** sink is a nonblocking, whole-chunk write. There is no audio queue or blocking retry. */
internal class PcmPipeWriter(
    private val sink: (ByteArray, Int) -> Boolean,
    private val closeSink: () -> Unit,
) : AutoCloseable {
    private val lock = ReentrantLock()
    private val bytes = ByteArray(PCM_CHUNK_SAMPLES * 2)
    private var closed = false

    fun offer(samples: ShortArray, count: Int): Boolean {
        require(count in 1..minOf(samples.size, PCM_CHUNK_SAMPLES))
        if (!lock.tryLock()) return false
        try {
            if (closed) return false
            for (index in 0 until count) {
                val value = samples[index].toInt()
                bytes[2 * index] = value.toByte()
                bytes[2 * index + 1] = (value shr 8).toByte()
            }
            return sink(bytes, count * 2)
        } finally {
            bytes.fill(0)
            lock.unlock()
        }
    }

    override fun close() = lock.withLock {
        if (!closed) {
            closed = true
            bytes.fill(0)
            closeSink()
        }
    }
}

/** Returns the raw peak. A smooth knee preserves quieter samples in an overloaded chunk. */
internal fun limitPcm(samples: ShortArray, count: Int): Int {
    var peak = 0
    for (index in 0 until count) peak = maxOf(peak, abs(samples[index].toInt()))
    if (peak <= PCM_LIMIT_THRESHOLD) return peak
    for (index in 0 until count) {
        val value = samples[index].toInt()
        val excess = abs(value) - 24_000
        if (excess > 0) {
            val compressed = 24_000 + 4_000 * excess / (4_000 + excess)
            samples[index] = (if (value < 0) -compressed else compressed).toShort()
        }
    }
    return peak
}

internal data class SpeechCounts(val partials: Int, val segments: Int, val clippedChunks: Int = 0)

internal class RecognitionCounts {
    private val partials = AtomicInteger()
    private val segments = AtomicInteger()
    private val clippedChunks = AtomicInteger()

    fun heard(final: Boolean) {
        (if (final) segments else partials).incrementAndGet()
    }

    fun clipped() {
        clippedChunks.incrementAndGet()
    }

    fun drain() = SpeechCounts(partials.getAndSet(0), segments.getAndSet(0), clippedChunks.getAndSet(0))
}
