package org.callguard.android

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Process
import android.os.SystemClock
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit
private const val SECONDARY_DEADLINE_MS = 200L

/** One AudioRecord and at most one in-flight PCM chunk per recognizer. */
internal class VoiceCapture(
    private val models: Map<CallLanguage, File>,
    private val selected: CallLanguage,
    private val platform: DeviceSpeechSession?,
    private val canRecord: () -> Boolean,
    private val ready: () -> Unit,
    private val changed: () -> Unit,
    private val failure: () -> Unit,
    cloudEnabled: Boolean = false,
) : AutoCloseable {
    private val lock = Any()
    private val primary = if (platform == null) models.keys.first() else selected
    private val englishFolder = models[CallLanguage.EN].takeUnless { primary == CallLanguage.EN }
    private val speech = SpeechStreams(listOfNotNull(primary, CallLanguage.EN.takeIf { englishFolder != null }), cloudEnabled)
    private val counts = RecognitionCounts()
    private val activity = PcmActivity()
    private var recorder: AudioRecord? = null
    private var closed = false

    fun start() {
        Thread(::read, "CallGuard microphone").start()
    }

    fun snapshot(): SpeechSnapshot = synchronized(lock) { speech.snapshot() }
    fun disableCloud() = synchronized(lock) { speech.disableCloud() }
    fun lastActivityAt(): Long = synchronized(lock) { activity.lastAt }

    fun drainCounts() = counts.drain()

    fun receivePlatform(text: String, final: Boolean, chunkAt: Long, resultAt: Long) {
        publish(selected, text, final, chunkAt, resultAt)
    }

    override fun close() {
        synchronized(lock) {
            closed = true
            speech.clear()
            activity.clear()
            // stop() unblocks a blocking AudioRecord.read. The worker owns release().
            runCatching { recorder?.stop() }
        }
    }

    private fun isClosed() = synchronized(lock) { closed }

    @SuppressLint("MissingPermission")
    private fun read() {
        val pcm = PcmChunk(PCM_CHUNK_SAMPLES)
        try {
            Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
            (if (platform == null) Decoder.open(models.getValue(primary)) else null).use { main ->
                val english = englishFolder?.let { folder ->
                    runCatching { EnglishDecoder(Decoder.open(folder)) }
                        .getOrNull().also { if (it == null) dropEnglish() }
                }
                english.use {
                    val format = AudioFormat.Builder()
                        .setSampleRate(SPEECH_RATE)
                        .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .build()
                    val minimum = AudioRecord.getMinBufferSize(SPEECH_RATE, format.channelMask, format.encoding)
                    if (minimum <= 0) throw IOException("Unsupported microphone format")
                    val record = synchronized(lock) {
                        if (closed || !canRecord()) return
                        AudioRecord.Builder()
                            .setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
                            .setAudioFormat(format)
                            .setBufferSizeInBytes(maxOf(minimum, PCM_CHUNK_SAMPLES * 4))
                            .build().also { recorder = it }
                    }
                    try {
                        synchronized(lock) {
                            if (closed || !canRecord()) return
                            if (record.state != AudioRecord.STATE_INITIALIZED) throw IOException("Microphone unavailable")
                            record.startRecording()
                            if (record.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
                                throw IOException("Microphone did not start")
                            }
                        }
                        ready()
                        recognize(record, main, english, pcm)
                    } finally {
                        synchronized(lock) {
                            runCatching { record.stop() }
                            recorder = null
                            record.release()
                        }
                    }
                }
            }
        } catch (_: Exception) {
            if (!isClosed()) failure()
        } catch (_: LinkageError) {
            if (!isClosed()) failure()
        } finally {
            pcm.close()
        }
    }

    private fun recognize(record: AudioRecord, main: Decoder?, english: EnglishDecoder?, pcm: PcmChunk) {
        val budget = DecodeBudget()
        var secondary = english
        while (!isClosed()) {
            val count = record.read(pcm.samples, 0, pcm.samples.size, AudioRecord.READ_BLOCKING)
            val chunkAt = SystemClock.elapsedRealtime()
            val started = SystemClock.elapsedRealtimeNanos()
            if (count <= 0) throw IOException("Microphone read failed")
            synchronized(lock) {
                if (closed) return
                activity.receive(pcm.samples, count, chunkAt)
            }
            val peak = limitPcm(pcm.samples, count)
            if (BuildConfig.DEBUG && peak > PCM_LIMIT_THRESHOLD) synchronized(lock) {
                if (!closed) counts.clipped()
            }
            val pending = secondary?.submit(pcm.samples, count)
            val decoded = pcm.consume {
                if (platform != null) platform.offer(it, count, chunkAt)
                main?.decode(it, count)
            }
            if (decoded != null) publish(primary, decoded.text, decoded.final, chunkAt, SystemClock.elapsedRealtime())
            val second = pending?.let {
                val remaining = (SECONDARY_DEADLINE_MS - (SystemClock.elapsedRealtime() - chunkAt)).coerceAtLeast(0)
                runCatching { it.get(remaining, TimeUnit.MILLISECONDS) }.getOrNull()
            }
            if (second != null) publish(CallLanguage.EN, second.text, second.final, chunkAt, SystemClock.elapsedRealtime())
            val rates = budget.chunk(count * 1_000_000_000L / SPEECH_RATE, decoded?.nanos ?: 0, second?.nanos,
                SystemClock.elapsedRealtimeNanos() - started, peak)
            if (rates != null) GuardDiagnostics.rates(primary.takeIf { main != null }, rates)
            if (secondary != null && (second == null || rates?.dropEnglish == true)) {
                secondary.close()
                secondary = null
                dropEnglish()
            }
        }
    }

    private fun publish(language: CallLanguage, text: String, final: Boolean, chunkAt: Long, resultAt: Long) {
        val notify = synchronized(lock) {
            if (closed) return
            val updated = speech.receive(language, text, final, chunkAt, resultAt.takeUnless { final })
            if (BuildConfig.DEBUG && text.isNotBlank() &&
                (updated || final || platform != null && language == selected)
            ) counts.heard(final)
            updated
        }
        if (notify) changed()
    }

    private fun dropEnglish() {
        synchronized(lock) { if (!closed) speech.drop(CallLanguage.EN) }
        if (!isClosed()) changed()
    }
}

private data class Decoded(val text: String, val final: Boolean, val nanos: Long)

private class Decoder(private val model: Model, private val recognizer: Recognizer) : AutoCloseable {
    fun decode(samples: ShortArray, count: Int): Decoded {
        val started = SystemClock.elapsedRealtimeNanos()
        val final = recognizer.acceptWaveForm(samples, count)
        val text = if (final) JSONObject(recognizer.result).optString("text")
            else JSONObject(recognizer.partialResult).optString("partial")
        return Decoded(text, final, SystemClock.elapsedRealtimeNanos() - started)
    }

    override fun close() {
        try { recognizer.close() } finally { model.close() }
    }

    companion object {
        fun open(folder: File): Decoder {
            val model = Model(folder.absolutePath)
            try {
                return Decoder(model, Recognizer(model, SPEECH_RATE.toFloat()))
            } catch (error: Throwable) {
                model.close()
                throw error
            }
        }
    }
}

private class EnglishDecoder(private val decoder: Decoder) : AutoCloseable {
    private val worker = Executors.newSingleThreadExecutor { Thread(it, "CallGuard English recognition") }

    fun submit(samples: ShortArray, count: Int): Future<Decoded> {
        val copy = samples.copyOf(count)
        return worker.submit<Decoded> {
            try { decoder.decode(copy, count) } finally { copy.fill(0) }
        }
    }

    override fun close() {
        if (worker.isShutdown) return
        // If a chunk missed its deadline, let it finish and wipe its PCM before closing Vosk.
        worker.execute { runCatching { decoder.close() } }
        worker.shutdown()
    }
}
