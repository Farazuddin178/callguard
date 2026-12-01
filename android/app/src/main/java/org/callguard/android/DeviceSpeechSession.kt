package org.callguard.android

import android.annotation.TargetApi
import android.content.Context
import android.media.AudioFormat
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import java.io.IOException
import java.util.concurrent.atomic.AtomicLong

/** Main looper owns the provider and its retries. Capture can only offer PCM to the current pipe. */
@TargetApi(33)
internal class DeviceSpeechSession(
    private val context: Context,
    private val language: CallLanguage,
    private val active: () -> Boolean,
    private val result: (text: String, final: Boolean, chunkAt: Long, resultAt: Long) -> Unit,
    private val ready: () -> Unit,
    private val failed: () -> Unit,
) : AutoCloseable {
    private val handler = Handler(Looper.getMainLooper())
    private val restarts = RecognitionRestarts()
    private val retry = Runnable { start() }
    private var closed = false
    @Volatile private var run: Run? = null

    private class Run(val recognizer: SpeechRecognizer, val pipe: AudioPipe) {
        val progress = RecognitionProgress()
        var readBytes = 0L
        var lastProgress = 0L
        var deliveredSegment = false
    }

    fun start() {
        if (closed || !active()) return
        val recognizer = runCatching { SpeechRecognizer.createOnDeviceSpeechRecognizer(context) }.getOrNull()
        if (recognizer == null) {
            fail(PlatformFallback.CREATION_FAILED)
            return
        }
        val pipe = runCatching { AudioPipe.open() }.getOrNull()
        if (pipe == null) {
            runCatching { recognizer.destroy() }
            fail(PlatformFallback.PIPE_OPEN_FAILED)
            return
        }
        val current = Run(recognizer, pipe)
        run = current
        val intent = offlineIntent(language)
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe.readEnd)
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
            .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, SPEECH_RATE)
            .putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
        runCatching {
            recognizer.setRecognitionListener(listener(current))
            recognizer.startListening(intent)
        }.onFailure { end(current, PlatformFallback.START_FAILED, retryable = true) }
    }

    fun offer(samples: ShortArray, count: Int, chunkAt: Long) {
        val current = run ?: return
        val pipe = current.pipe
        pipe.firstOfferedAt.compareAndSet(0, chunkAt)
        try {
            if (pipe.writer.offer(samples, count)) {
                pipe.lastWriteAt.set(chunkAt)
                pipe.written.addAndGet(count * 2L)
            }
        } catch (_: Exception) {
            // A broken pipe is processed on the main looper by the heartbeat.
            pipe.broken = true
        }
    }

    fun checkProgress(now: Long, activityAt: Long) {
        val current = run ?: return
        if (!active()) {
            close()
            return
        }
        val first = current.pipe.firstOfferedAt.get()
        if (first == 0L) return
        if (current.pipe.broken) {
            end(current, PlatformFallback.PIPE_WRITE_FAILED, retryable = true)
            return
        }
        if (!observeReader(current, now)) return
        val maximumWait = if (current.readBytes == 0L) 3_000 else 1_500
        val progressAt = current.lastProgress.takeIf { it > 0 } ?: first
        if (now - progressAt >= maximumWait) fail(PlatformFallback.PIPE_STALLED)
        else if (current.progress.stalled(now, activityAt, first)) {
            end(current, PlatformFallback.TEXT_STALLED, retryable = true)
        }
    }

    private fun observeReader(current: Run, now: Long): Boolean {
        val consumed = runCatching { current.pipe.consumedBytes() }.getOrElse {
            fail(PlatformFallback.PIPE_READ_FAILED)
            return false
        }
        if (consumed > current.readBytes) {
            val first = current.readBytes == 0L
            current.readBytes = consumed
            current.lastProgress = now
            if (first) ready()
        }
        return run === current
    }

    private fun deliver(current: Run, bundle: Bundle?, final: Boolean): Boolean {
        if (run !== current || !active()) return false
        val now = SystemClock.elapsedRealtime()
        // Android may let a provider ignore EXTRA_AUDIO_SOURCE. Accept only after it reads the pipe.
        if (!observeReader(current, now) || current.readBytes == 0L) return false
        val text = bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
        current.progress.heard(text, final)
        if (final && text.isNotBlank()) restarts.recognizedFinal()
        result(text, final, current.pipe.lastWriteAt.get(), now)
        return text.isNotBlank()
    }

    private fun listener(current: Run) = object : RecognitionListener {
        override fun onPartialResults(partialResults: Bundle?) {
            deliver(current, partialResults, false)
        }

        override fun onSegmentResults(segmentResults: Bundle) {
            if (deliver(current, segmentResults, true)) current.deliveredSegment = true
        }

        override fun onResults(results: Bundle?) {
            val healthy = current.deliveredSegment || deliver(current, results, true)
            end(current, PlatformFallback.SESSION_ENDED, retryable = true, healthyEnd = healthy)
        }

        override fun onEndOfSegmentedSession() = end(current, PlatformFallback.SESSION_ENDED,
            retryable = true, healthyEnd = current.deliveredSegment)

        override fun onError(error: Int) {
            if (run !== current || !active()) return
            val diagnostic = platformSpeechError(error)
            GuardDiagnostics.speechRecognizerError(diagnostic)
            end(current, PlatformFallback.PROVIDER_ERROR, diagnostic.retryable, errorCode = diagnostic.code)
        }

        override fun onReadyForSpeech(params: Bundle?) = Unit
        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) { buffer?.fill(0) }
        override fun onEndOfSpeech() = Unit
        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }

    private fun end(current: Run, reason: PlatformFallback, retryable: Boolean, healthyEnd: Boolean = false,
        errorCode: Int? = null) {
        if (run !== current) return
        releaseRun()
        if (!active() || closed) return
        result("", false, 0, SystemClock.elapsedRealtime())
        val delay = restarts.nextDelay(retryable, healthyEnd)
        if (delay == null) fail(exhaustedFallback(reason, retryable), reason, errorCode)
        else handler.postDelayed(retry, delay)
    }

    private fun releaseRun() {
        val current = run ?: return
        run = null
        runCatching { current.pipe.close() }
        runCatching { current.recognizer.cancel() }
        runCatching { current.recognizer.destroy() }
    }

    private fun fail(reason: PlatformFallback, cause: PlatformFallback = reason, errorCode: Int? = null) {
        if (closed) return
        close()
        if (active()) {
            GuardDiagnostics.platformFallback(reason, cause, errorCode)
            failed()
        }
    }

    override fun close() {
        if (closed) return
        closed = true
        restarts.close()
        handler.removeCallbacks(retry)
        releaseRun()
    }
}

private class AudioPipe(val readEnd: ParcelFileDescriptor, writeEnd: ParcelFileDescriptor) : AutoCloseable {
    private val reader = ParcelFileDescriptor.AutoCloseInputStream(readEnd)
    val firstOfferedAt = AtomicLong()
    val lastWriteAt = AtomicLong()
    val written = AtomicLong()
    @Volatile var broken = false

    val writer = PcmPipeWriter(sink = { bytes, size ->
        try {
            // Chunks are 3200 bytes or smaller, below Android/Linux PIPE_BUF.
            if (Os.write(writeEnd.fileDescriptor, bytes, 0, size) != size) throw IOException("Short pipe write")
            true
        } catch (error: ErrnoException) {
            if (error.errno == OsConstants.EAGAIN || error.errno == OsConstants.EINTR) false else throw error
        }
    }, closeSink = { writeEnd.close() })

    // Android FileInputStream.available() measures unread bytes in this pipe without consuming them.
    fun consumedBytes(): Long = written.get() - reader.available()

    override fun close() {
        try { writer.close() } finally { reader.close() }
    }

    companion object {
        fun open(): AudioPipe {
            val (read, write) = ParcelFileDescriptor.createPipe()
            try {
                val descriptor = write.fileDescriptor
                val flags = Os.fcntlInt(descriptor, OsConstants.F_GETFL, 0)
                Os.fcntlInt(descriptor, OsConstants.F_SETFL, flags or OsConstants.O_NONBLOCK)
                return AudioPipe(read, write)
            } catch (error: Exception) {
                runCatching { read.close() }
                runCatching { write.close() }
                throw error
            }
        }
    }
}
