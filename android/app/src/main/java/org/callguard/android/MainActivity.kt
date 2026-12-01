package org.callguard.android

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.WindowInsets
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.Toast
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

class MainActivity : Activity() {
    private var scroll: ScrollView? = null
    private var practiceFeedback: Int? = null
    private var practiceWarningMs: Long? = null
    private var asked = false
    private var revealSetup = false
    private var renderedSetup: SetupReadiness? = null
    private val handler = Handler(Looper.getMainLooper())
    private val pollSetup = Runnable { refreshDeviceModel() }
    private val deviceModels = mutableMapOf<CallLanguage, OfflineModel>()
    private var modelCheck: AutoCloseable? = null
    private val modelDownloads = mutableMapOf<CallLanguage, AutoCloseable>()
    private val downloadErrors = mutableSetOf<CallLanguage>()
    private val pendingDownloads = mutableSetOf<CallLanguage>()
    private val semanticBundle by lazy { SemanticBundle.fromApk(this) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        asked = savedInstanceState?.getBoolean("asked") ?: false
        route(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        route(intent)
        if (visibleActivity === this) refreshDeviceModel(forceRender = true)
    }

    private fun route(intent: Intent) {
        // Debug acoustic replay is routed only by the debug receiver.
        if (intent.action == ACTION_SETUP) revealSetup = true
    }

    override fun onResume() {
        super.onResume()
        visibleActivity = this
        refreshDeviceModel(forceRender = true)
    }

    override fun onPause() {
        if (visibleActivity === this) visibleActivity = null
        handler.removeCallbacks(pollSetup)
        modelCheck?.close()
        modelCheck = null
        CallGuardAccessibilityService.instance?.stopPractice()
        super.onPause()
    }

    override fun onDestroy() {
        modelDownloads.values.forEach { it.close() }
        super.onDestroy()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putBoolean("asked", asked)
        super.onSaveInstanceState(outState)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<String>, grants: IntArray) {
        super.onRequestPermissionsResult(code, permissions, grants)
        render()
    }

    private fun readiness(language: CallLanguage) =
        readiness(this, language, deviceModels[language] ?: OfflineModel.CHECKING, semanticBundle)

    private fun render() {
        if (isFinishing || isDestroyed) return
        val language = NativeSettings.language(this)
        val context = localized(language)
        fun text(id: Int) = context.getString(id)
        val service = CallGuardAccessibilityService.instance
        val model = NativeSettings.models(this)
        val semanticModels = NativeSettings.semanticModels(this)
        val setup = readiness(language)
        renderedSetup = setup
        val offset = if (revealSetup) 0 else scroll?.scrollY ?: 0
        revealSetup = false
        val page = context.panel(20).apply { setBackgroundColor(paper) }
        val body = ScrollView(context).apply {
            isFillViewport = true
            addView(page)
        }
        body.setOnApplyWindowInsetsListener { view, insets ->
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT >= 30) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            } else {
                view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
                    insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
        scroll = body
        setContentView(body)
        body.post { body.scrollTo(0, offset) }

        page.addView(ImageView(context).apply {
            setImageResource(R.drawable.ic_callguard)
            importantForAccessibility = ImageView.IMPORTANT_FOR_ACCESSIBILITY_NO
        }, LinearLayout.LayoutParams(context.dp(56), context.dp(56)))
        page.label(text(R.string.brand), 35f, heading = true)
        page.space()
        page.label(text(R.string.android_call_setup))

        val checklist = page.card(R.string.android_setup_title)
        val languages = listOf(R.string.android_language_en, R.string.android_language_hi)
        checklist.action(context.getString(R.string.android_setup_language, text(languages[language.ordinal]))) {
            if (busy()) return@action
            AlertDialog.Builder(this@MainActivity).setTitle(text(R.string.language))
                .setSingleChoiceItems(languages.map(::text).toTypedArray(), language.ordinal) { dialog, index ->
                    dialog.dismiss()
                    if (!busy()) {
                        NativeSettings.language(this, CallLanguage.entries[index])
                        practiceFeedback = null
                        practiceWarningMs = null
                        refreshDeviceModel(forceRender = true)
                    }
                }
                .setNegativeButton(text(R.string.close), null).show()
        }

        checklist.setupRow(text(R.string.android_setup_microphone), setup.microphoneStatus)
        if (!setup.microphone && asked && !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) {
            checklist.label(text(R.string.android_permissions_retry))
        }
        checklist.setupRow(text(R.string.android_setup_accessibility), setup.accessibilityStatus)
        when (setup.accessibility) {
            AccessibilitySetup.NEEDED -> {
                checklist.label(text(R.string.android_disclosure))
                checklist.label(text(R.string.android_accessibility_step))
            }
            AccessibilitySetup.UNBOUND -> checklist.label(text(R.string.android_setup_unbound))
            AccessibilitySetup.BOUND -> Unit
        }
        checklist.setupRow(
            context.getString(R.string.android_setup_speech, context.languageName(language)),
            setup.speech, setup.vosk.progress,
        )
        checklist.label(text(when (setup.platform) {
            OfflineModel.CHECKING -> R.string.android_setup_platform_checking
            OfflineModel.INSTALLED -> R.string.android_setup_platform_ready
            OfflineModel.DOWNLOADABLE -> R.string.android_setup_platform_downloadable
            OfflineModel.PENDING -> R.string.android_setup_platform_pending
            OfflineModel.UNAVAILABLE -> R.string.android_setup_platform_unavailable
            OfflineModel.ERROR -> R.string.android_setup_platform_error
        }))
        if (setup.vosk.installed) checklist.label(text(R.string.android_setup_vosk_ready))
        else if (setup.speech != SetupStatus.DONE || setup.vosk.progress != null) {
            checklist.label(context.getString(R.string.android_setup_vosk_size, language.sizeMb))
        }
        if (setup.speech == SetupStatus.FAILED) checklist.label(text(R.string.android_model_failed))
        if (setup.speech == SetupStatus.DONE && setup.vosk.progress != null) {
            checklist.label(context.getString(R.string.android_setup_vosk_progress, setup.vosk.progress))
        }

        checklist.setupRow(text(R.string.android_setup_ai), setup.aiStatus, setup.ai?.progress)
        when (setup.aiStatus) {
            SetupStatus.UNAVAILABLE -> checklist.label(text(R.string.android_setup_ai_unavailable))
            SetupStatus.DONE -> Unit
            else -> {
                val size = (requireNotNull(semanticBundle).totalBytes + 999_999) / 1_000_000
                checklist.label(context.getString(R.string.android_setup_ai_size, size))
                if (setup.aiStatus == SetupStatus.FAILED) checklist.label(text(R.string.android_semantic_failed))
            }
        }

        checklist.space()
        setup.next?.let { next ->
            val retry = when (next) {
                SetupStep.MICROPHONE -> asked
                SetupStep.ACCESSIBILITY -> setup.accessibility == AccessibilitySetup.UNBOUND
                SetupStep.SPEECH -> setup.speech == SetupStatus.FAILED
                SetupStep.AI -> setup.aiStatus == SetupStatus.FAILED
            }
            checklist.action(text(if (retry) R.string.android_setup_retry else R.string.android_setup_get_ready)) {
                runStep(next, language)
            }.isEnabled = task == null || next == SetupStep.MICROPHONE || next == SetupStep.ACCESSIBILITY
        }
        if (setup.platform == OfflineModel.INSTALLED && !setup.vosk.installed && setup.vosk.progress == null) {
            if (setup.vosk.failed) checklist.label(text(R.string.android_model_failed))
            checklist.action(context.getString(R.string.android_setup_vosk_size, language.sizeMb), paper, ink) {
                runStep(SetupStep.SPEECH, language)
            }.isEnabled = task == null
        }
        if (setup.accessibility != AccessibilitySetup.BOUND && Build.VERSION.SDK_INT >= 33) {
            checklist.label(text(R.string.android_restricted_help))
            checklist.action(text(R.string.android_app_info)) { appInfo() }
        }

        val test = page.card(R.string.android_speech_check)
        test.label(text(R.string.android_test_help))
        test.space()
        test.action(text(R.string.android_test)) {
            val active = CallGuardAccessibilityService.instance
            val current = readiness(language)
            val blocker = current.guardBlocker
            when {
                blocker != null -> showPracticeBlocker(blocker)
                active == null -> showPracticeBlocker(SetupStep.ACCESSIBILITY)
                active.isGuarding() -> showPracticeMessage(R.string.android_busy)
                NativeSettings.modelMaintenance -> showPracticeMessage(R.string.android_model_deleting)
                !active.practiceAvailable() -> showPracticeMessage(R.string.android_test_busy)
                else -> {
                    practiceFeedback = null
                    practiceWarningMs = null
                    active.test()
                    render()
                }
            }
        }
        practiceFeedback?.let { test.label(text(it)) }
        practiceWarningMs?.let { test.label(context.getString(R.string.android_practice_warning_time, it / 1000.0)) }

        val settings = page.card(R.string.settings)
        settings.addView(Switch(context).apply {
            this.text = context.getString(R.string.family_alert)
            textSize = 20f
            minHeight = context.dp(64)
            isChecked = NativeSettings.family(this@MainActivity)
            setOnCheckedChangeListener { _, checked -> NativeSettings.family(this@MainActivity, checked) }
        })
        settings.label(text(R.string.family_help))
        settings.addView(Switch(context).apply {
            this.text = context.getString(R.string.android_cloud_setting)
            minHeight = context.dp(56)
            isChecked = NativeSettings.cloud(this@MainActivity)
            setOnClickListener {
                if (!isChecked) {
                    NativeSettings.cloud(this@MainActivity, false)
                    service?.revokeCloud()
                } else {
                    isChecked = false
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle(text(R.string.android_cloud_setting))
                        .setMessage(text(R.string.android_cloud_consent))
                        .setNegativeButton(text(R.string.android_cloud_cancel), null)
                        .setPositiveButton(text(R.string.android_cloud_enable)) { _, _ ->
                            NativeSettings.cloud(this@MainActivity, true)
                            isChecked = true
                        }.show()
                }
            }
        })
        if (!NativeSettings.phonePermission(this)) {
            settings.space()
            settings.label(text(R.string.android_setup_phone_help))
            settings.action(text(R.string.android_setup_phone_permission)) {
                requestPermissions(arrayOf(Manifest.permission.READ_PHONE_STATE), 2)
            }
        }
        settings.space()
        settings.action(text(R.string.android_model_delete)) {
            if (busy()) return@action
            AlertDialog.Builder(this@MainActivity).setTitle(text(R.string.android_model_delete_title))
                .setPositiveButton(text(R.string.android_model_delete)) { _, _ ->
                    modelTask(ModelTask()) {
                        val speechDeleted = model.deleteAll()
                        semanticModels.deleteAll() && speechDeleted
                    }
                }
                .setNegativeButton(text(R.string.close), null).show()
        }.isEnabled = task == null
    }

    private fun LinearLayout.card(heading: Int): LinearLayout {
        space(16)
        return context.panel().apply {
            background = context.rounded(Color.WHITE)
            label(context.getString(heading), 25f, heading = true)
            space()
            this@card.addView(this, LinearLayout.LayoutParams(-1, -2))
        }
    }

    private fun LinearLayout.setupRow(title: String, status: SetupStatus, progress: Int? = null) {
        val state = when (status) {
            SetupStatus.DONE -> R.string.android_setup_done
            SetupStatus.NEEDED -> R.string.android_setup_needed
            SetupStatus.WORKING -> R.string.android_setup_working
            SetupStatus.FAILED -> R.string.android_setup_failed
            SetupStatus.UNAVAILABLE -> R.string.android_setup_unavailable
        }
        space()
        label(title, heading = true)
        label(
            if (status == SetupStatus.WORKING) context.getString(state, requireNotNull(progress))
            else context.getString(state),
            color = if (status == SetupStatus.FAILED) red else ink,
        )
    }

    private fun refreshDeviceModel(forceRender: Boolean = false) {
        if (forceRender) render() else renderSetupChanges()
        handler.removeCallbacks(pollSetup)
        handler.postDelayed(pollSetup, 3_000)
        if (CallGuardAccessibilityService.instance?.isGuarding() == true || modelCheck != null) return
        val language = NativeSettings.language(this)
        if (!onDeviceSpeechAvailable(this)) {
            deviceModels[language] = OfflineModel.UNAVAILABLE
            renderSetupChanges()
            return
        }
        var completed = false
        val check = checkOfflineModel(this, language) { status ->
            completed = true
            modelCheck = null
            if (status == OfflineModel.INSTALLED) downloadErrors.remove(language)
            if (status != OfflineModel.PENDING && status != OfflineModel.DOWNLOADABLE) pendingDownloads.remove(language)
            deviceModels[language] = when {
                language in downloadErrors -> OfflineModel.ERROR
                status == OfflineModel.DOWNLOADABLE && language in pendingDownloads -> OfflineModel.PENDING
                else -> status
            }
            renderSetupChanges()
        }
        if (!completed) modelCheck = check
    }

    private fun renderSetupChanges() {
        if (visibleActivity === this && renderedSetup != readiness(NativeSettings.language(this))) render()
    }

    private fun runStep(step: SetupStep, language: CallLanguage) {
        when (step) {
            SetupStep.MICROPHONE -> {
                if (asked && !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) appInfo()
                else {
                    asked = true
                    requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 1)
                }
            }
            SetupStep.ACCESSIBILITY -> open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            SetupStep.SPEECH -> {
                if (busy()) return
                if (deviceModels[language] !in setOf(OfflineModel.INSTALLED, OfflineModel.UNAVAILABLE)) {
                    downloadErrors.remove(language)
                    modelDownloads.remove(language)?.close()
                    modelDownloads[language] = downloadOfflineModel(this, language) { status ->
                        if (status == OfflineModel.ERROR) downloadErrors.add(language)
                        if (status == OfflineModel.INSTALLED) downloadErrors.remove(language)
                        if (status == OfflineModel.PENDING) pendingDownloads.add(language)
                        else pendingDownloads.remove(language)
                        deviceModels[language] = status
                        renderSetupChanges()
                    }
                }
                modelTask(ModelTask(speech = language)) { progress ->
                    NativeSettings.models(this).install(language, progress)
                    true
                }
            }
            SetupStep.AI -> semanticBundle?.let { bundle ->
                modelTask(ModelTask(isAi = true)) { progress ->
                    NativeSettings.semanticModels(this).install(bundle, progress)
                    true
                }
            }
        }
    }

    private fun showPracticeBlocker(step: SetupStep) {
        val strings = localized(NativeSettings.language(this))
        AlertDialog.Builder(this@MainActivity)
            .setMessage(strings.getString(step.blockerMessage(NativeSettings.accessibility(this))))
            .setPositiveButton(strings.getString(R.string.android_setup_open)) { _, _ ->
                revealSetup = true
                render()
            }
            .setNegativeButton(strings.getString(R.string.close), null)
            .show()
    }

    private fun showPracticeMessage(message: Int) {
        practiceFeedback = message
        render()
    }

    private fun appInfo() = open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))

    private fun busy(): Boolean {
        val guarding = CallGuardAccessibilityService.instance?.isGuarding() == true
        if (guarding) notify(R.string.android_busy)
        return guarding || task != null
    }

    private class ModelTask(val speech: CallLanguage? = null, val isAi: Boolean = false) {
        val progress = AtomicInteger(0)
    }

    private fun modelTask(job: ModelTask, run: ((Int) -> Unit) -> Boolean) {
        if (busy()) return
        task = job
        job.speech?.let(failedSpeech::remove)
        if (job.isAi) failedAi = false
        NativeSettings.modelMaintenance = job.speech == null && !job.isAi
        render()
        val main = applicationContext.mainExecutorCompat()
        work.execute {
            val ok = runCatching { run(job.progress::set) }.getOrDefault(false)
            main.execute {
                NativeSettings.modelMaintenance = false
                task = null
                if (job.speech != null) {
                    if (ok) needsVosk.remove(job.speech) else failedSpeech.add(job.speech)
                } else if (job.isAi) failedAi = !ok
                else if (!ok) visibleActivity?.notify(R.string.android_model_delete_failed)
                visibleActivity?.render()
            }
        }
    }

    private fun notify(message: Int) {
        val text = localized(NativeSettings.language(this)).getString(message)
        Toast.makeText(this, text, Toast.LENGTH_LONG).show()
    }

    internal companion object {
        private val work = Executors.newSingleThreadExecutor()
        private var visibleActivity: MainActivity? = null
        const val ACTION_SETUP = "org.callguard.android.SHOW_SETUP"
        private var task: ModelTask? = null
        private val failedSpeech = mutableSetOf<CallLanguage>()
        private val needsVosk = mutableSetOf<CallLanguage>()
        private var failedAi = false

        fun readiness(
            context: Context, language: CallLanguage, platform: OfflineModel, semantic: SemanticBundle?,
        ) = SetupReadiness(
            NativeSettings.microphonePermission(context),
            NativeSettings.accessibility(context),
            if (language in needsVosk) OfflineModel.ERROR else platform,
            ModelSetup(
                NativeSettings.models(context).installed(language) != null,
                task?.takeIf { it.speech == language }?.progress?.get(),
                language in failedSpeech,
            ),
            semantic?.let {
                ModelSetup(
                    NativeSettings.semanticModels(context).installed(it) != null,
                    task?.takeIf { it.isAi }?.progress?.get(),
                    failedAi,
                )
            },
        )

        fun reportPlatformModel(language: CallLanguage, status: OfflineModel) {
            visibleActivity?.let {
                it.deviceModels[language] = status
                it.renderSetupChanges()
            }
        }

        fun requireVosk(language: CallLanguage) {
            needsVosk += language
            visibleActivity?.renderSetupChanges()
        }

        fun reportPracticeFailure(message: Int) {
            visibleActivity?.showPracticeMessage(message)
        }

        fun reportPracticeSetupRequired(step: SetupStep) {
            visibleActivity?.showPracticeBlocker(step)
        }

        fun refreshSetup() {
            visibleActivity?.render()
        }

        fun reportPractice(heardSpeech: Boolean) {
            visibleActivity?.let { activity ->
                activity.practiceFeedback = if (heardSpeech) R.string.android_test_heard else R.string.android_test_quiet
                activity.render()
            }
        }

        fun reportPracticeWarning(milliseconds: Long) {
            visibleActivity?.let { activity ->
                activity.practiceWarningMs = milliseconds
                activity.render()
            }
        }
    }
}
