package org.callguard.android

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.WindowInsets
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.Toast
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private var scroll: ScrollView? = null
    private var modelError: Int? = null
    private var practiceFeedback: Int? = null
    private var practiceWarningMs: Long? = null
    private var asked = false
    private val deviceModels = mutableMapOf<CallLanguage, OfflineModel>()
    private val modelChecks = mutableListOf<AutoCloseable>()
    private val modelDownloads = mutableMapOf<CallLanguage, AutoCloseable>()
    private val semanticBundle by lazy { SemanticBundle.fromApk(this) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        asked = savedInstanceState?.getBoolean("asked") ?: false
    }

    override fun onResume() {
        super.onResume()
        visibleActivity = this
        refreshDeviceModels()
    }

    override fun onPause() {
        if (visibleActivity === this) visibleActivity = null
        closeModelChecks()
        CallGuardAccessibilityService.instance?.stopPractice()
        super.onPause()
    }

    override fun onDestroy() {
        modelDownloads.values.forEach { it.close() }
        modelDownloads.clear()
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

    private fun render() {
        if (isFinishing || isDestroyed) return
        val language = NativeSettings.language(this)
        val context = localized(language)
        fun text(id: Int) = context.getString(id)
        val permissions = NativeSettings.ready(this)
        val service = CallGuardAccessibilityService.instance
        val model = NativeSettings.models(this)
        val requested = language.requestedModels()
        val missing = requested.filter { model.installed(it) == null }
        val installed = deviceModels[language] == OfflineModel.INSTALLED || language !in missing
        val offset = scroll?.scrollY ?: 0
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

        val speech = page.card(R.string.language)
        val languages = listOf(R.string.android_language_en, R.string.android_language_hi)
        val selected = text(languages[language.ordinal])
        speech.action(selected) {
            if (busy()) return@action
            AlertDialog.Builder(this@MainActivity).setTitle(text(R.string.language))
                .setSingleChoiceItems(languages.map(::text).toTypedArray(), language.ordinal) { dialog, index ->
                    dialog.dismiss()
                    if (!busy()) {
                        NativeSettings.language(this, CallLanguage.entries[index])
                        modelError = null
                        practiceFeedback = null
                        practiceWarningMs = null
                        refreshDeviceModels()
                    }
                }
                .setNegativeButton(text(R.string.close), null).show()
        }
        speech.label(text(R.string.android_platform_privacy))
        speech.deviceModelStatuses(requested)
        val downloadable = requested.filter { deviceModels[it] == OfflineModel.DOWNLOADABLE }
        if (downloadable.isNotEmpty()) {
            speech.space()
            speech.action(text(R.string.android_platform_download)) {
                if (!busy()) downloadable.forEach(::requestDeviceModel)
            }
        }
        if (onDeviceSpeechAvailable(this)) {
            speech.space()
            speech.action(text(R.string.android_platform_refresh)) { if (!busy()) refreshDeviceModels() }
        }
        speech.space(16)
        speech.label(text(R.string.android_vosk_fallback), heading = true)
        speech.label(text(R.string.android_model_network))
        speech.label(context.getString(R.string.android_model_languages, context.languageList(requested)))
        speech.space()
        when {
            working && workMessage != R.string.android_semantic_downloading -> speech.label(text(workMessage))
            missing.isEmpty() -> speech.label(text(R.string.android_model_ready), heading = true)
            else -> {
                speech.label(context.getString(R.string.android_models_missing, context.languageList(missing)))
                val button = if (missing.size == 1) R.string.android_model_download else R.string.android_model_download_both
                speech.action(context.getString(button, missing.sumOf { it.sizeMb })) {
                    modelTask(R.string.android_model_downloading, R.string.android_model_failed) {
                        missing.forEach(model::install)
                        true
                    }
                }
            }
        }
        modelError?.takeUnless { it == R.string.android_semantic_failed }?.let { speech.label(text(it), color = red) }

        val semanticModels = NativeSettings.semanticModels(this)
        semanticBundle?.let { bundle ->
            val semantic = page.card(R.string.android_semantic_model)
            semantic.label(text(R.string.android_semantic_help))
            semantic.space()
            when {
                working && workMessage == R.string.android_semantic_downloading -> semantic.label(text(workMessage))
                semanticModels.installed(bundle) != null -> semantic.label(text(R.string.android_semantic_installed), heading = true)
                else -> {
                    val sizeMb = (bundle.totalBytes + 999_999) / 1_000_000
                    semantic.action(context.getString(R.string.android_semantic_download, sizeMb)) {
                        modelTask(R.string.android_semantic_downloading, R.string.android_semantic_failed) {
                            semanticModels.install(bundle)
                            true
                        }
                    }.isEnabled = !working
                }
            }
            if (modelError == R.string.android_semantic_failed) semantic.label(text(R.string.android_semantic_failed), color = red)
        }

        val access = page.card(R.string.android_permissions)
        access.label(text(R.string.android_permissions_help))
        access.space()
        if (permissions) access.label(text(R.string.android_permissions_ready), heading = true)
        else {
            access.action(text(R.string.android_permissions)) {
                asked = true
                requestPermissions(NativeSettings.permissions, 1)
            }
            if (asked) {
                access.label(text(R.string.android_permissions_retry))
                access.space()
                access.action(text(R.string.android_app_info)) { appInfo() }
            }
        }

        val accessibility = page.card(R.string.android_accessibility)
        accessibility.label(text(R.string.android_disclosure))
        accessibility.space()
        accessibility.picture(text(R.string.android_accessibility), text(R.string.brand), checked = service != null)
        accessibility.label(text(R.string.android_accessibility_step))
        accessibility.space()
        if (service != null) accessibility.label(text(R.string.android_accessibility_ready), heading = true)
        else accessibility.action(text(R.string.android_accessibility)) { open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
        if (Build.VERSION.SDK_INT >= 33 && service == null) {
            accessibility.space(16)
            accessibility.picture(text(R.string.android_app_info) + "  ⋮", text(R.string.android_restricted))
            accessibility.label(text(R.string.android_restricted_help))
            accessibility.space()
            accessibility.action(text(R.string.android_app_info)) { appInfo() }
        }

        val test = page.card(R.string.android_speech_check)
        test.deviceModelStatuses(requested)
        test.label(text(R.string.android_test_help))
        test.space()
        test.action(text(R.string.android_test)) {
            val active = CallGuardAccessibilityService.instance
            when {
                active == null || !NativeSettings.microphonePermission(this) -> render()
                deviceModels[language] != OfflineModel.INSTALLED && model.installed(language) == null ->
                    notify(R.string.android_model_required)
                active.isGuarding() -> notify(R.string.android_busy)
                !active.test() -> notify(R.string.android_test_busy)
                else -> {
                    practiceFeedback = null
                    practiceWarningMs = null
                    render()
                }
            }
        }.isEnabled = installed && !working && NativeSettings.microphonePermission(this) && service != null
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
        settings.space()
        settings.action(text(R.string.android_model_delete)) {
            if (busy()) return@action
            AlertDialog.Builder(this@MainActivity).setTitle(text(R.string.android_model_delete_title))
                .setPositiveButton(text(R.string.android_model_delete)) { _, _ ->
                    modelTask(R.string.android_model_deleting, R.string.android_model_delete_failed) {
                        val speechDeleted = model.deleteAll()
                        semanticModels.deleteAll() && speechDeleted
                    }
                }
                .setNegativeButton(text(R.string.close), null).show()
        }.isEnabled = !working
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

    private fun LinearLayout.deviceModelStatuses(requested: List<CallLanguage>) {
        requested.forEach { language ->
            val status = when (deviceModels[language] ?: OfflineModel.UNAVAILABLE) {
                OfflineModel.CHECKING -> R.string.android_model_checking
                OfflineModel.INSTALLED -> R.string.android_platform_installed
                OfflineModel.DOWNLOADABLE -> R.string.android_platform_downloadable
                OfflineModel.PENDING -> R.string.android_platform_pending
                OfflineModel.UNAVAILABLE -> R.string.android_platform_unavailable
            }
            label(context.getString(R.string.android_platform_status, context.languageName(language),
                context.getString(status)))
        }
    }

    private fun closeModelChecks() {
        modelChecks.forEach { it.close() }
        modelChecks.clear()
    }

    private fun refreshDeviceModels() {
        closeModelChecks()
        val requested = NativeSettings.language(this).requestedModels()
        val available = onDeviceSpeechAvailable(this)
        requested.forEach { deviceModels[it] = if (available) OfflineModel.CHECKING else OfflineModel.UNAVAILABLE }
        render()
        if (!available) return
        requested.forEach { language ->
            modelChecks += checkOfflineModel(this, language) { status ->
                deviceModels[language] = status
                if (visibleActivity === this) render()
            }
        }
    }

    private fun requestDeviceModel(language: CallLanguage) {
        modelDownloads.remove(language)?.close()
        modelDownloads[language] = downloadOfflineModel(this, language) { status ->
            deviceModels[language] = status
            if (visibleActivity === this) render()
        }
    }

    private fun LinearLayout.picture(title: String, row: String, checked: Boolean? = null) {
        addView(context.panel(10).apply {
            background = context.rounded(paper, 14)
            importantForAccessibility = LinearLayout.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
            label(title, 18f, heading = true)
            space()
            label(if (checked == true) "$row  ✓" else row, 19f, heading = true).apply {
                gravity = Gravity.CENTER_VERTICAL
                setPadding(context.dp(12), context.dp(8), context.dp(12), context.dp(8))
                background = context.rounded(amber, 8)
            }
        }, LinearLayout.LayoutParams(-1, -2))
        space()
    }

    private fun appInfo() = open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))

    private fun busy(): Boolean {
        val guarding = CallGuardAccessibilityService.instance?.isGuarding() == true
        if (guarding) notify(R.string.android_busy)
        return guarding || working
    }

    private fun modelTask(progress: Int, errorMessage: Int, run: () -> Boolean) {
        if (busy()) return
        NativeSettings.modelMaintenance = true
        workMessage = progress
        modelError = null
        render()
        val main = applicationContext.mainExecutorCompat()
        work.execute {
            val ok = runCatching(run).getOrDefault(false)
            main.execute {
                NativeSettings.modelMaintenance = false
                val activity = visibleActivity
                if (!ok) activity?.modelError = errorMessage
                activity?.render()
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
        private var workMessage = R.string.android_model_downloading
        private val working get() = NativeSettings.modelMaintenance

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
