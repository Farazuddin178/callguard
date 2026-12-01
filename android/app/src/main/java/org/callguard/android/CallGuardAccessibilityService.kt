package org.callguard.android

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import android.telephony.TelephonyManager
import android.view.accessibility.AccessibilityEvent
import android.widget.Toast
import java.io.File
import java.io.FileInputStream
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import org.vosk.LibVosk

class CallGuardAccessibilityService : AccessibilityService() {
    private val handler = Handler(Looper.getMainLooper())
    private val state = GuardState()
    private val audio by lazy { requireNotNull(getSystemService(AudioManager::class.java)) }
    private val phone = PhoneCallMonitor(this, changed = { subscription, next ->
        if (connected && state.phoneState(subscription, next)) {
            releaseCapture(PracticeFailure.INTERRUPTED)
            if (state.risk == null) {
                clearAlert()
                startIssue = null
            }
            poll()
        }
    }, reset = {
        state.clearPhoneStates()
        if (session?.kind == SessionKind.CALL) {
            clearAlert()
            releaseCapture()
        }
    })
    private var removeModeListener: (() -> Unit)? = null
    private val power by lazy { requireNotNull(getSystemService(PowerManager::class.java)) }
    private val keyguard by lazy { requireNotNull(getSystemService(KeyguardManager::class.java)) }
    private lateinit var overlay: CallOverlay
    private var session: CaptureSession? = null
    private var practiceAlert = false
    private var practiceWarningMs: Long? = null
    private var practiceEngine: RecognitionEngine? = null
    private var startIssue: Int? = null
    private var setupAfterCall = false
    private var lastPresentation = Overlay.HIDDEN
    private var connected = false
    private var screenReceiverRegistered = false
    private var tts: TextToSpeech? = null
    private var ttsReady: Boolean? = null
    private var warningLanguage: CallLanguage? = null
    private var warningText: String? = null
    private var alertLanguage: CallLanguage? = null
    private var voiceUnavailable = false

    private inner class CaptureSession(
        val kind: SessionKind,
        val language: CallLanguage,
        val models: Map<CallLanguage, File>,
        val engine: ScoreEngine,
        val startedAt: Long,
        val clip: PracticeClip?,
    ) {
        val throttle = ScoreThrottle { engine.scoreIntervalMs }
        val scoreTask = Runnable { score(this) }
        val changePosted = AtomicBoolean()
        val remaining = ArrayDeque<RecognitionEngine>()
        var activeEngine: RecognitionEngine? = null
        var modelProbe: AutoCloseable? = null
        var platform: DeviceSpeechSession? = null
        var captureEpoch = 0
        var captureStartedAt = startedAt
        var microphoneReady = false
        var streamCount: Int? = null
        var sampleStarted = false
        var sample: MediaPlayer? = null
        var practiceFinishAt: Long? = null
        var playbackStartedAt: Long? = null
        var clipDurationMs = 0
        var playbackCompleted = false
        val prepareLimit = Runnable { playbackFailed(this) }
        val playbackLimit = Runnable { finishPractice(this) }
        var countsStart = 0L
        var partialRuleAt: Long? = null
        var capture: VoiceCapture? = null
        var revision = 0L
        var scoreStartedAt: Long? = null
        var cloudPolicy = if (kind == SessionKind.CALL && NativeSettings.cloud(this@CallGuardAccessibilityService))
            CloudPolicy() else null
        var cloudRequest: CloudRequest? = null
        var cloudTimeout: Runnable? = null
        var cloudMessage: String? = null
        var cloudMessageRed = false
        var scoredCloudFinal = 0L
    }

    private val heartbeat = Runnable { poll() }
    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            poll()
        }
    }

    // Accessibility events are never inspected or used to identify the call screen.
    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (connected) {
            overlay.invalidateLayout()
            render()
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        if (connected) return
        connected = true
        instance = this
        overlay = CallOverlay(this)
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenReceiver, filter, RECEIVER_NOT_EXPORTED)
        else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(screenReceiver, filter)
        }
        screenReceiverRegistered = true
        if (Build.VERSION.SDK_INT >= 31) removeModeListener = observeAudioMode()
        tts = TextToSpeech(this) { status ->
            handler.post {
                if (connected) {
                    ttsReady = status == TextToSpeech.SUCCESS
                    speakWarning()
                }
            }
        }
        poll()
        MainActivity.refreshSetup()
    }

    private fun visible() = power.isInteractive && !keyguard.isKeyguardLocked

    @android.annotation.TargetApi(31)
    private fun observeAudioMode(): () -> Unit {
        val listener = AudioManager.OnModeChangedListener {
            if (connected) {
                updateCall(it == AudioManager.MODE_IN_CALL)
                poll()
            }
        }
        audio.addOnModeChangedListener(mainExecutor, listener)
        return { audio.removeOnModeChangedListener(listener) }
    }

    private fun updateCall(active: Boolean = audio.mode == AudioManager.MODE_IN_CALL) {
        val previously = state.inCall
        if (active && !previously && state.kind == null) clearAlert()
        state.updateCall(active)
        if (state.kind == null) releaseCapture(PracticeFailure.INTERRUPTED)
        if (!active) startIssue = null
        if (previously && !active && state.risk?.level == RiskLevel.SCAM_LIKELY) {
            state.showCallControls(false)
        }
    }

    private fun poll() {
        handler.removeCallbacks(heartbeat)
        if (!connected) return
        phone.update()
        updateCall()
        if (!visible() || !NativeSettings.microphonePermission(this)) {
            state.stop()
            releaseCapture(PracticeFailure.INTERRUPTED)
            clearAlert()
        }
        val now = SystemClock.elapsedRealtime()
        session?.let { current ->
            if (current.capture == null && now - current.startedAt > 25_000 ||
                !current.microphoneReady && now - current.captureStartedAt > 30_000 ||
                current.scoreStartedAt?.let { now - it > 5_000 } == true
            ) {
                captureFailed(current)
            } else {
                val activityAt = current.capture?.lastActivityAt() ?: 0
                current.platform?.checkProgress(now, activityAt)
                if (session !== current) return@let
                if (current.countsStart != 0L && now - current.countsStart >= 60_000) reportCounts(current, now)
                if (activityAt > 0) state.soundActivity(activityAt)
                if (state.checkSilence(now)) {
                    releaseCapture()
                    toast(R.string.silence)
                } else {
                    score(current)
                    if (current.practiceFinishAt?.let { now >= it } == true && session === current) {
                        finishPractice(current)
                    }
                }
            }
        }
        render()
        if (power.isInteractive) handler.postDelayed(heartbeat, if (session != null || state.inCall) 125 else 500)
    }

    private fun tapCall() {
        updateCall()
        if (!state.inCall || !visible()) return
        begin(SessionKind.CALL)
    }

    internal fun test(): Boolean {
        updateCall()
        if (phoneBusy() || !visible()) return false
        return begin(SessionKind.PRACTICE)
    }

    internal fun practiceAvailable() = connected && visible() && !phoneBusy() && session == null &&
        !NativeSettings.modelMaintenance

    internal fun evaluateClip(clip: PracticeClip): Boolean {
        if (!BuildConfig.DEBUG || !connected) return false
        updateCall()
        if (phoneBusy() || !visible()) return false
        return begin(SessionKind.PRACTICE, clip)
    }

    internal fun isGuarding() = session != null

    internal fun stopPractice() {
        if (session?.kind == SessionKind.PRACTICE || practiceAlert) stop()
    }

    private fun begin(kind: SessionKind, clip: PracticeClip? = null): Boolean {
        val tappedAt = SystemClock.elapsedRealtime()
        if (session != null) return false
        if (!NativeSettings.microphonePermission(this)) {
            showStartIssue(kind, SetupStep.MICROPHONE.blockerMessage())
            return false
        }
        if (NativeSettings.modelMaintenance) {
            showStartIssue(kind, R.string.android_model_deleting)
            return false
        }
        val language = clip?.language ?: NativeSettings.language(this)
        val store = NativeSettings.models(this)
        val models = language.requestedModels().mapNotNull { requested ->
            store.installed(requested)?.let { requested to it }
        }.toMap()
        if (language !in models && !onDeviceSpeechAvailable(this)) {
            showStartIssue(kind, SetupStep.SPEECH.blockerMessage())
            return false
        }
        clearAlert()
        startIssue = null
        if (!state.tap(kind, SystemClock.elapsedRealtime())) {
            showStartIssue(kind, R.string.android_setup_call_unavailable)
            return false
        }
        val current = CaptureSession(kind, language, models, ScoreEngine(this), tappedAt, clip)
        session = current
        if (!render()) return false

        val bundle = runCatching { assets.open("detect.js").bufferedReader().use { it.readText() } }.getOrNull()
        if (bundle == null) {
            captureFailed(current)
            return false
        }
        current.engine.open(bundle) { success ->
            if (session === current) {
                if (success) selectEngine(current) else captureFailed(current)
            }
        }
        if (session === current) current.engine.openSemantic {
            if (session === current) {
                current.revision = -1
                score(current)
            }
        }
        poll()
        return true
    }

    private fun selectEngine(current: CaptureSession) {
        val choose: (OfflineModel) -> Unit = { status ->
            if (session === current) {
                MainActivity.reportPlatformModel(current.language, status)
                val voskCount = current.models.size.takeIf { current.language in current.models } ?: 0
                current.remaining.addAll(engineOrder(Build.VERSION.SDK_INT, status, voskCount))
                startNextEngine(current)
            }
        }
        if (onDeviceSpeechAvailable(this)) current.modelProbe = checkOfflineModel(this, current.language, choose)
        else choose(OfflineModel.UNAVAILABLE)
    }

    private fun canCapture(current: CaptureSession): Boolean = visible() && NativeSettings.microphonePermission(this) &&
        if (current.kind == SessionKind.CALL) audio.mode == AudioManager.MODE_IN_CALL else !phoneBusy()

    private fun startNextEngine(current: CaptureSession) {
        updateCall()
        if (session !== current || !canCapture(current)) return
        resetCapture(current)
        val mode = current.remaining.removeFirstOrNull()
        if (mode == null) {
            val needsSpeech = current.language !in current.models
            if (needsSpeech && current.activeEngine == RecognitionEngine.ANDROID_ON_DEVICE) {
                MainActivity.requireVosk(current.language)
            }
            captureFailed(
                current,
                if (needsSpeech) SetupStep.SPEECH.blockerMessage() else R.string.android_capture_failed,
                if (needsSpeech) PracticeFailure.SPEECH_SETUP_REQUIRED else PracticeFailure.CAPTURE_FAILED,
            )
            return
        }
        current.activeEngine = mode
        GuardDiagnostics.engine(mode)
        current.captureStartedAt = SystemClock.elapsedRealtime()
        current.revision = 0
        val epoch = current.captureEpoch
        fun live() = session === current && current.captureEpoch == epoch
        fun startPractice() {
            if (current.kind == SessionKind.PRACTICE && !current.sampleStarted) {
                current.sampleStarted = true
                playSample(current)
            }
        }
        var models = when (mode) {
            RecognitionEngine.ANDROID_ON_DEVICE -> current.models.filterKeys { it == CallLanguage.EN && it != current.language }
            RecognitionEngine.VOSK_DUAL -> current.models
            RecognitionEngine.VOSK_SINGLE -> current.models.entries.take(1).associate { it.key to it.value }
        }
        if (models.isNotEmpty()) {
            // Only CallGuard's allowlisted debug metrics are needed.
            val voskReady = runCatching { LibVosk.vosk_set_log_level(Int.MIN_VALUE) }.isSuccess
            if (!voskReady && mode != RecognitionEngine.ANDROID_ON_DEVICE) {
                captureFailed(current)
                return
            }
            if (!voskReady) models = emptyMap()
        }
        val platform = if (Build.VERSION.SDK_INT >= 33 && mode == RecognitionEngine.ANDROID_ON_DEVICE) {
            DeviceSpeechSession(this, current.language, active = { live() && canCapture(current) },
                result = { words, final, chunkAt, resultAt ->
                    if (live()) {
                        current.capture?.receivePlatform(words, final, chunkAt, resultAt)
                        if (words.isNotBlank()) score(current)
                    }
                }, ready = { if (live()) startPractice() }, failed = { if (live()) startNextEngine(current) })
        } else null
        current.platform = platform
        val microphone = VoiceCapture(models, current.language, platform, canRecord = {
            canCapture(current)
        }, ready = {
            handler.post {
                if (live() && canCapture(current)) {
                    val now = SystemClock.elapsedRealtime()
                    if (!state.ready) state.microphoneStarted(now)
                    current.microphoneReady = true
                    current.countsStart = now
                    GuardDiagnostics.microphone(true)
                    if (render()) {
                        if (platform != null) platform.start() else startPractice()
                    }
                }
            }
        }, changed = {
            if (current.changePosted.compareAndSet(false, true)) handler.post {
                current.changePosted.set(false)
                if (live()) {
                    render()
                    score(current)
                }
            }
        }, failure = {
            handler.post {
                if (live()) {
                    if (platform != null) GuardDiagnostics.platformFallback(PlatformFallback.CAPTURE_FAILED)
                    startNextEngine(current)
                }
            }
        }, cloudEnabled = current.cloudPolicy != null)
        current.capture = microphone
        if (render()) microphone.start()
    }

    private fun score(current: CaptureSession) {
        if (session !== current || !state.ready) return
        val playbackStartedAt = current.playbackStartedAt
        if (current.clip != null && playbackStartedAt == null) return
        val speech = current.capture?.snapshot() ?: return
        if (speech.revision == current.revision &&
            !current.engine.hasUnscoredFinal(speech, current.captureEpoch, playbackStartedAt)) return
        current.throttle.changed()
        val now = SystemClock.elapsedRealtime()
        val delay = current.throttle.remaining(now) ?: return
        handler.removeCallbacks(current.scoreTask)
        if (delay > 0) {
            handler.postDelayed(current.scoreTask, delay)
            return
        }
        if (!current.throttle.take(now)) return
        current.revision = speech.revision
        val inputs = speech.candidates()
        val candidates = if (playbackStartedAt == null) inputs else inputs.filter { it.chunkAt >= playbackStartedAt }
        if (candidates.isEmpty()) {
            current.throttle.finished()
            return
        }
        current.scoreStartedAt = now
        val epoch = current.captureEpoch
        current.engine.score(candidates, current.language, speech, epoch, playbackStartedAt) result@{ scored ->
            if (session !== current) return@result
            current.scoreStartedAt = null
            current.throttle.finished()
            if (current.captureEpoch != epoch) {
                score(current)
                return@result
            }
            if (scored == null) {
                captureFailed(current)
                return@result
            }
            val previous = state.risk
            if (current.partialRuleAt == null) current.partialRuleAt = scored.partialRuleAt
            state.scored(scored.risk)
            current.clip?.scored(SystemClock.elapsedRealtime(), scored.risk)
            if (state.risk != previous) state.risk?.let(GuardDiagnostics::risk)
            if (previous?.level != RiskLevel.SCAM_LIKELY && scored.risk.level == RiskLevel.SCAM_LIKELY) {
                practiceAlert = current.kind == SessionKind.PRACTICE
                if (practiceAlert) {
                    practiceEngine = current.activeEngine
                    practiceWarningMs = SystemClock.elapsedRealtime() - current.startedAt
                    if (current.clip?.continueAfterRed != true) {
                        state.stop(keepAlert = true)
                        releaseCapture()
                    }
                }
                warningLanguage = current.language
                warningText = null
                alertLanguage = current.language
                if (render()) {
                    val alertedAt = SystemClock.elapsedRealtime()
                    GuardDiagnostics.alert((alertedAt - scored.chunkAt).coerceAtLeast(0),
                        current.partialRuleAt?.let { alertedAt - it })
                    if (current.clip == null) practiceWarningMs?.let { MainActivity.reportPracticeWarning(it) }
                    speakWarning()
                }
            } else render()
            if (session === current && current.cloudPolicy != null &&
                !current.engine.hasUnscoredFinal(speech, epoch, playbackStartedAt)) {
                val lastFinal = speech.cloudFinals.maxOfOrNull { it.chunkAt }
                if (lastFinal != null && lastFinal > current.scoredCloudFinal) {
                    current.scoredCloudFinal = lastFinal
                    current.cloudPolicy?.record(lastFinal, state.risk?.level ?: RiskLevel.SAFE)
                    askCloud(current, manual = false, scoredThrough = lastFinal)
                }
            }
            score(current)
        }
    }

    private fun askCloud(current: CaptureSession, manual: Boolean, scoredThrough: Long = Long.MAX_VALUE) {
        val policy = current.cloudPolicy ?: return
        if (session !== current || !state.ready || !current.microphoneReady ||
            current.cloudRequest != null || !NativeSettings.cloud(this)) return
        val now = SystemClock.elapsedRealtime()
        val finals = current.capture?.snapshot()?.cloudFinals.orEmpty()
            .filter { it.chunkAt <= scoredThrough && now - it.chunkAt <= SILENCE_MS }.sortedBy { it.chunkAt }
        val revision = finals.lastOrNull()?.chunkAt ?: return
        val level = state.risk?.level ?: RiskLevel.SAFE
        if (!policy.take(now, revision, level, manual)) return
        val text = cloudExcerpt(finals.joinToString(" ") { it.text })
        if (text.isBlank()) return

        val request = CloudRequest()
        current.cloudRequest = request
        fun finish(answer: CloudAnswer?) {
            if (session !== current || current.cloudRequest !== request) return
            cancelCloudRequest(current)
            val currentLevel = state.risk?.level ?: RiskLevel.SAFE
            if (answer != null && NativeSettings.cloud(this)) {
                if (answer.escalates || (currentLevel != RiskLevel.SCAM_LIKELY &&
                        (answer.verdict != "genuine" || currentLevel == RiskLevel.CAREFUL))) {
                    val messageId = when {
                        answer.escalates -> R.string.android_cloud_scam
                        answer.verdict == "genuine" -> R.string.android_cloud_genuine
                        else -> R.string.android_cloud_unsure
                    }
                    current.cloudMessage = localized(current.language).getString(messageId)
                        .replace("{reason}", answer.reason.trimEnd('.', '!', '?', '।'))
                    current.cloudMessageRed = answer.escalates
                    if (answer.escalates) {
                        state.cloudWarning()
                        alertLanguage = current.language
                    }
                    warningLanguage = current.language
                    warningText = current.cloudMessage
                    if (render()) speakWarning()
                    return
                }
            }
            render()
        }
        val timeout = Runnable { finish(null) }
        current.cloudTimeout = timeout
        if (!render()) return
        handler.postDelayed(timeout, CLOUD_TIMEOUT_MS.toLong())
        request.start(text, current.language) { answer -> handler.post { finish(answer) } }
    }

    private fun cancelCloudRequest(current: CaptureSession) {
        current.cloudTimeout?.let(handler::removeCallbacks)
        current.cloudTimeout = null
        current.cloudRequest?.close()
        current.cloudRequest = null
    }

    internal fun revokeCloud() {
        val current = session ?: return
        cancelCloudRequest(current)
        current.cloudPolicy = null
        current.capture?.disableCloud()
        if (current.cloudMessage != null) {
            warningLanguage = null
            warningText = null
            tts?.stop()
        }
        current.cloudMessage = null
        state.clearCloudWarning()
        render()
    }

    private fun playSample(current: CaptureSession) {
        try {
            val player = MediaPlayer()
            current.sample = player
            player.setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build())
            if (Build.VERSION.SDK_INT >= 28) {
                audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                    .firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
                    ?.let { player.setPreferredDevice(it) }
            }
            val clip = current.clip
            if (clip != null) {
                FileInputStream(clip.file).use { player.setDataSource(it.fd) }
            } else {
                assets.openFd(current.language.sample).use {
                    player.setDataSource(it.fileDescriptor, it.startOffset, it.length)
                }
            }
            player.setOnPreparedListener {
                if (session === current && current.sample === it) {
                    handler.removeCallbacks(current.prepareLimit)
                    runCatching {
                        val duration = if (clip != null) it.duration.also { require(it > 0) } else 0
                        it.start()
                        if (clip != null) {
                            val now = SystemClock.elapsedRealtime()
                            current.capture?.drainCounts()
                            current.clipDurationMs = duration
                            current.playbackStartedAt = now
                            clip.playbackStarted(now, duration)
                            if (clip.maxPlaybackMs <= duration) {
                                handler.postDelayed(current.playbackLimit, clip.maxPlaybackMs)
                            }
                        }
                    }.onFailure { playbackFailed(current) }
                }
            }
            player.setOnCompletionListener {
                if (session === current && current.sample === it) {
                    current.playbackCompleted = clip != null
                    current.practiceFinishAt = SystemClock.elapsedRealtime() + 2_500
                }
            }
            player.setOnErrorListener { failed, _, _ ->
                if (session === current && current.sample === failed) playbackFailed(current)
                true
            }
            player.prepareAsync()
            if (clip != null) handler.postDelayed(current.prepareLimit, 20_000)
        } catch (_: Exception) {
            playbackFailed(current)
        }
    }

    private fun finishPractice(current: CaptureSession) {
        if (session !== current) return
        if (current.clip == null) MainActivity.reportPractice((current.capture?.snapshot()?.heardAt ?: 0) > 0)
        if (current.clip != null && practiceAlert) {
            state.stop(keepAlert = true)
            releaseCapture()
            render()
        } else stop()
    }

    private fun playbackFailed(current: CaptureSession) =
        captureFailed(current, failure = PracticeFailure.PLAYBACK_UNSUPPORTED_OR_UNREADABLE)

    private fun speakWarning() {
        val language = warningLanguage ?: return
        val ready = ttsReady ?: return
        warningLanguage = null
        val message = warningText
        warningText = null
        val engine = tts
        val voice = if (ready && engine != null) runCatching {
            val locale = Locale.forLanguageTag("${language.tag}-IN")
            engine.voices.orEmpty()
                .filter { !it.isNetworkConnectionRequired && it.locale.language == locale.language &&
                    "notInstalled" !in it.features.orEmpty() }
                .maxWithOrNull(compareBy({ it.locale.country == "IN" }, { it.quality }))
        }.getOrNull() else null
        val spoken = voice != null && engine != null && runCatching {
            engine.setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build())
            engine.setVoice(voice) == TextToSpeech.SUCCESS &&
                engine.speak(message ?: localized(language).getString(R.string.warning), TextToSpeech.QUEUE_FLUSH,
                    null, "callguard-warning") == TextToSpeech.SUCCESS
        }.getOrDefault(false)
        voiceUnavailable = !spoken
        if (voiceUnavailable) render()
    }

    private fun captureFailed(
        current: CaptureSession,
        message: Int = R.string.android_capture_failed,
        failure: PracticeFailure = PracticeFailure.CAPTURE_FAILED,
    ) {
        if (session !== current) return
        state.stop(keepAlert = true)
        releaseCapture(failure)
        if (current.clip == null && state.risk?.level != RiskLevel.SCAM_LIKELY) {
            showStartIssue(current.kind, message)
        } else {
            render()
            if (current.clip == null) toast(message)
        }
    }

    private fun showStartIssue(kind: SessionKind, message: Int) {
        if (kind == SessionKind.CALL) {
            startIssue = message
            render()
        } else if (message == SetupStep.SPEECH.blockerMessage() || message == SetupStep.MICROPHONE.blockerMessage()) {
            MainActivity.reportPracticeSetupRequired(
                if (message == SetupStep.SPEECH.blockerMessage()) SetupStep.SPEECH else SetupStep.MICROPHONE,
            )
        } else MainActivity.reportPracticeFailure(message)
    }

    private fun reportCounts(current: CaptureSession, now: Long) {
        if (BuildConfig.DEBUG && current.countsStart != 0L) {
            current.capture?.drainCounts()?.let {
                GuardDiagnostics.speechCounts(now - current.countsStart, it)
                if (current.playbackStartedAt != null) current.clip?.counts(it)
            }
        }
        if (current.countsStart != 0L) current.countsStart = now
    }

    private fun resetPlayback(current: CaptureSession) {
        handler.removeCallbacks(current.prepareLimit)
        handler.removeCallbacks(current.playbackLimit)
        current.practiceFinishAt = null
        current.sample?.release()
        current.sample = null
        current.sampleStarted = false
    }

    private fun resetCapture(current: CaptureSession) {
        current.captureEpoch++
        if (current.playbackStartedAt == null) resetPlayback(current)
        current.platform?.close()
        current.platform = null
        current.capture?.close()
        if (current.microphoneReady) GuardDiagnostics.microphone(false)
        reportCounts(current, SystemClock.elapsedRealtime())
        current.microphoneReady = false
        current.countsStart = 0
        current.capture = null
        current.streamCount = null
        overlay.clearWords()
        handler.removeCallbacks(current.scoreTask)
    }

    private fun releaseCapture(failure: PracticeFailure? = null) {
        val current = session ?: return
        session = null
        cancelCloudRequest(current)
        if (warningText != null) {
            warningLanguage = null
            warningText = null
        }
        current.cloudMessage = null
        val playedMs = when {
            current.playbackCompleted -> current.clipDurationMs
            current.playbackStartedAt == null -> 0
            else -> runCatching { current.sample?.currentPosition ?: 0 }.getOrDefault(0)
                .coerceIn(0, current.clipDurationMs)
        }
        if (current.playbackStartedAt != null) resetPlayback(current)
        current.modelProbe?.close()
        resetCapture(current)
        current.throttle.clear()
        current.engine.close()
        tts?.stop()
        current.clip?.finished(current.activeEngine, playedMs,
            failure ?: PracticeFailure.INTERRUPTED.takeIf { current.playbackStartedAt == null })
    }

    private fun clearAlert() {
        state.stop()
        warningLanguage = null
        warningText = null
        voiceUnavailable = false
        practiceAlert = false
        practiceWarningMs = null
        practiceEngine = null
        alertLanguage = null
        tts?.stop()
    }

    private fun stop() {
        clearAlert()
        releaseCapture()
        render()
    }

    private fun render(): Boolean {
        val presentation = when {
            !visible() -> Overlay.HIDDEN
            state.inCall && startIssue != null -> Overlay.MODELS
            !state.inCall && setupAfterCall && state.kind == null && state.risk == null -> Overlay.MODEL_SETUP
            else -> state.overlay(canOffer = true)
        }
        val current = session
        val snapshot = current?.capture?.snapshot()
        val languages = snapshot?.streams?.map { it.language }.orEmpty()
        if (current != null && current.streamCount != languages.size) {
            current.streamCount = languages.size
            GuardDiagnostics.streams(languages.size)
            if (current.activeEngine == RecognitionEngine.VOSK_DUAL && languages.size == 1) {
                current.activeEngine = RecognitionEngine.VOSK_SINGLE
                current.remaining.remove(RecognitionEngine.VOSK_SINGLE)
                GuardDiagnostics.engine(RecognitionEngine.VOSK_SINGLE)
            }
        }
        if (presentation != lastPresentation) {
            lastPresentation = presentation
            GuardDiagnostics.state(presentation)
        }
        val hearing = current?.let {
            val installed = if (it.activeEngine == RecognitionEngine.ANDROID_ON_DEVICE) it.models.keys + it.language
                else it.models.keys
            hearingStatus(it.language, installed, languages)
        }
            ?: HearingStatus(emptyList(), emptyList())
        val result = overlay.show(
            presentation, selectedLanguage(), state.risk, current?.capture != null,
            state.inCall, practiceAlert, voiceUnavailable, NativeSettings.family(this),
            hearing, setupAfterCall, current?.activeEngine ?: practiceEngine,
            pillWords(state.ready, snapshot?.streams.orEmpty()), practiceWarningMs,
            current?.cloudPolicy != null && state.ready && current.microphoneReady,
            current?.cloudRequest != null,
            current?.cloudMessage?.takeIf { state.risk?.level != RiskLevel.SCAM_LIKELY || current.cloudMessageRed },
            startIssue,
        )
        if (!result) {
            val wasGuarding = session != null
            clearAlert()
            releaseCapture(PracticeFailure.OVERLAY_FAILED)
            overlay.remove()
            if (wasGuarding) toast(R.string.android_capture_failed)
        }
        return result
    }

    internal fun overlayAction(action: CallOverlay.Action) {
        when (action) {
            CallOverlay.Action.GUARD -> tapCall()
            CallOverlay.Action.FIX_SETUP -> {
                val intent = Intent(this, MainActivity::class.java).setAction(MainActivity.ACTION_SETUP)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                if (open(intent, newTask = true)) {
                    startIssue = null
                    render()
                }
            }
            CallOverlay.Action.ASK_AI -> session?.let { askCloud(it, manual = true) }
            CallOverlay.Action.SETUP -> if (state.inCall || phoneBusy()) {
                setupAfterCall = true
                render()
            } else if (open(Intent(this, MainActivity::class.java), newTask = true)) {
                setupAfterCall = false
                stop()
            }
            CallOverlay.Action.STOP -> {
                startIssue = null
                if (!state.inCall) setupAfterCall = false
                state.stop(keepAlert = session?.kind == SessionKind.CALL)
                if (state.risk == null) clearAlert()
                releaseCapture()
                render()
            }
            CallOverlay.Action.SHOW_CALL -> {
                state.showCallControls(true)
                render()
            }
            CallOverlay.Action.SHOW_WARNING -> {
                state.showCallControls(false)
                render()
            }
            CallOverlay.Action.HUNG_UP -> if (practiceAlert || !phoneBusy()) stop()
                else toast(R.string.android_hang_up_first)
            CallOverlay.Action.DIAL -> if (phoneBusy()) toast(R.string.android_hang_up_first)
                else if (open(Intent(Intent.ACTION_DIAL, Uri.parse("tel:1930")), newTask = true)) stop()
            CallOverlay.Action.FAMILY -> if (!practiceAlert && !phoneBusy() && NativeSettings.family(this)) {
                val text = localized(selectedLanguage()).getString(R.string.android_family_generic)
                val uri = Uri.Builder().scheme("https").authority("wa.me").appendQueryParameter("text", text).build()
                if (open(Intent(Intent.ACTION_VIEW, uri), newTask = true)) stop()
            }
        }
    }

    @SuppressLint("MissingPermission")
    @Suppress("DEPRECATION")
    private fun phoneBusy(): Boolean {
        if (audio.mode == AudioManager.MODE_IN_CALL) return true
        if (!NativeSettings.phonePermission(this)) return false
        val telephony = getSystemService(TelephonyManager::class.java)
        return runCatching { telephony?.callState }.getOrNull()?.let {
            it != TelephonyManager.CALL_STATE_IDLE
        } ?: false
    }

    private fun selectedLanguage() = session?.language ?: alertLanguage ?: NativeSettings.language(this)

    private fun toast(text: Int) {
        val message = localized(selectedLanguage()).getString(text)
        Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    }

    override fun onInterrupt() {
        if (connected) stop()
    }

    override fun onUnbind(intent: Intent?): Boolean {
        disconnect()
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        disconnect()
        super.onDestroy()
    }

    private fun disconnect() {
        if (!connected) return
        connected = false
        instance = null
        setupAfterCall = false
        startIssue = null
        handler.removeCallbacksAndMessages(null)
        clearAlert()
        releaseCapture(PracticeFailure.INTERRUPTED)
        phone.close()
        removeModeListener?.invoke()
        removeModeListener = null
        overlay.remove()
        tts?.shutdown()
        tts = null
        ttsReady = null
        if (screenReceiverRegistered) unregisterReceiver(screenReceiver)
        screenReceiverRegistered = false
        MainActivity.refreshSetup()
    }

    internal companion object {
        var instance: CallGuardAccessibilityService? = null
            private set
    }
}
