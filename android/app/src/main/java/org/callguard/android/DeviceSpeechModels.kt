package org.callguard.android

import android.annotation.TargetApi
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.ModelDownloadListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

internal fun onDeviceSpeechAvailable(context: Context): Boolean =
    Build.VERSION.SDK_INT >= MIN_EXTERNAL_AUDIO_SDK &&
        runCatching { SpeechRecognizer.isOnDeviceRecognitionAvailable(context) }.getOrDefault(false)

internal fun offlineIntent(language: CallLanguage): Intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language.indianTag)
    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
    .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)

@TargetApi(33)
internal fun checkOfflineModel(
    context: Context,
    language: CallLanguage,
    result: (OfflineModel) -> Unit,
): AutoCloseable {
    if (!onDeviceSpeechAvailable(context)) {
        result(OfflineModel.UNAVAILABLE)
        return AutoCloseable {}
    }
    val recognizer = runCatching { SpeechRecognizer.createOnDeviceSpeechRecognizer(context) }.getOrNull()
    if (recognizer == null) {
        result(OfflineModel.UNAVAILABLE)
        return AutoCloseable {}
    }
    val handler = Handler(Looper.getMainLooper())
    var closed = false
    lateinit var timeout: Runnable
    fun close() {
        if (closed) return
        closed = true
        handler.removeCallbacks(timeout)
        runCatching { recognizer.destroy() }
    }
    fun finish(status: OfflineModel) {
        if (closed) return
        close()
        result(status)
    }
    timeout = Runnable { finish(OfflineModel.UNAVAILABLE) }
    handler.postDelayed(timeout, 2_000)
    runCatching {
        recognizer.checkRecognitionSupport(offlineIntent(language), context.mainExecutorCompat(),
            object : RecognitionSupportCallback {
                override fun onSupportResult(support: RecognitionSupport) {
                    finish(modelStatus(language, support.installedOnDeviceLanguages, support.pendingOnDeviceLanguages,
                        support.supportedOnDeviceLanguages))
                }

                override fun onError(error: Int) = finish(OfflineModel.UNAVAILABLE)
            })
    }.onFailure { finish(OfflineModel.UNAVAILABLE) }
    return AutoCloseable { close() }
}

@TargetApi(33)
internal fun downloadOfflineModel(
    context: Context,
    language: CallLanguage,
    status: (OfflineModel) -> Unit,
): AutoCloseable {
    val recognizer = if (onDeviceSpeechAvailable(context)) {
        runCatching { SpeechRecognizer.createOnDeviceSpeechRecognizer(context) }.getOrNull()
    } else null
    if (recognizer == null) {
        status(OfflineModel.UNAVAILABLE)
        return AutoCloseable {}
    }
    var closed = false
    fun close() {
        if (closed) return
        closed = true
        runCatching { recognizer.destroy() }
    }
    fun finish(model: OfflineModel) {
        if (closed) return
        close()
        status(model)
    }
    status(OfflineModel.PENDING)
    val intent = offlineIntent(language)
    runCatching {
        if (Build.VERSION.SDK_INT >= 34) {
            recognizer.triggerModelDownload(intent, context.mainExecutorCompat(), object : ModelDownloadListener {
                override fun onSuccess() = finish(OfflineModel.INSTALLED)
                override fun onProgress(completedPercent: Int) = Unit
                override fun onScheduled() = finish(OfflineModel.PENDING)
                override fun onError(error: Int) = finish(OfflineModel.UNAVAILABLE)
            })
        } else {
            // API 33 has no download callback. The Activity checks again on resume or refresh.
            recognizer.triggerModelDownload(intent)
        }
    }.onFailure { finish(OfflineModel.UNAVAILABLE) }
    return AutoCloseable { close() }
}
