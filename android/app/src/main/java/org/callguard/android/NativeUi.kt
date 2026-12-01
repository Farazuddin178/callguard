package org.callguard.android

import android.Manifest
import android.content.Context
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import java.io.File
import java.util.Locale
import java.util.concurrent.Executor

internal object NativeSettings {
    var modelMaintenance = false
    private fun prefs(context: Context) = context.getSharedPreferences("settings", Context.MODE_PRIVATE)

    fun accessibility(context: Context): AccessibilitySetup {
        if (CallGuardAccessibilityService.instance != null) return AccessibilitySetup.BOUND
        val component = ComponentName(context, CallGuardAccessibilityService::class.java)
        val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
        return if (enabled.orEmpty().split(':').any { ComponentName.unflattenFromString(it) == component }) {
            AccessibilitySetup.UNBOUND
        } else AccessibilitySetup.NEEDED
    }
    fun microphonePermission(context: Context) =
        context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    fun phonePermission(context: Context) =
        context.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED

    fun language(context: Context): CallLanguage {
        val settings = prefs(context)
        val savedTag = settings.getString("language", null)
        val tag = savedTag ?: context.resources.configuration.locales[0].language
        val selected = CallLanguage.entries.firstOrNull { it.tag == tag } ?: CallLanguage.EN
        if (savedTag != null && savedTag != selected.tag) {
            settings.edit().putString("language", selected.tag).apply()
        }
        return selected
    }

    fun language(context: Context, language: CallLanguage) {
        prefs(context).edit().putString("language", language.tag).apply()
    }

    fun family(context: Context) = prefs(context).getBoolean("family_alert", false)

    fun cloud(context: Context) = prefs(context).getBoolean("cloud_ai", false)

    fun cloud(context: Context, optedIn: Boolean) {
        prefs(context).edit().putBoolean("cloud_ai", optedIn).apply()
    }

    fun family(context: Context, optedIn: Boolean) {
        prefs(context).edit().putBoolean("family_alert", optedIn).apply()
    }

    private var modelStore: ModelStore? = null

    fun models(context: Context): ModelStore = modelStore ?: ModelStore(File(context.noBackupFilesDir, "models")).also {
        modelStore = it
    }

    private var semanticModelStore: SemanticModelStore? = null

    fun semanticModels(context: Context): SemanticModelStore = semanticModelStore ?: SemanticModelStore(
        File(context.noBackupFilesDir, "semantic-models"), BuildConfig.SCAM_MODEL_BASE,
    ).also { semanticModelStore = it }
}

internal fun Context.localized(language: CallLanguage): Context {
    val locale = Locale.forLanguageTag(language.tag)
    return createConfigurationContext(Configuration(resources.configuration).apply {
        setLocale(locale)
        setLayoutDirection(locale)
    })
}

internal fun Context.mainExecutorCompat(): Executor {
    val handler = Handler(Looper.getMainLooper())
    return Executor { handler.post(it) }
}

internal fun Context.open(intent: Intent, newTask: Boolean = false): Boolean = runCatching {
    if (newTask) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    startActivity(intent)
    true
}.getOrElse {
    Toast.makeText(this, R.string.android_open_failed, Toast.LENGTH_LONG).show()
    false
}

internal val ink = Color.rgb(21, 28, 24)
internal val green = Color.rgb(33, 63, 50)
internal val paper = Color.rgb(243, 244, 241)
internal val amber = Color.rgb(255, 227, 158)
internal val red = Color.rgb(120, 13, 26)

internal fun Context.dp(value: Int): Int = (value * resources.displayMetrics.density + 0.5f).toInt()

internal fun Context.languageName(language: CallLanguage): String = getString(when (language) {
    CallLanguage.EN -> R.string.android_recognition_en
    CallLanguage.HI -> R.string.android_recognition_hi
})

internal fun Context.languageList(languages: List<CallLanguage>): String =
    languages.joinToString(" + ") { languageName(it) }

internal fun Context.engineName(engine: RecognitionEngine): String = getString(when (engine) {
    RecognitionEngine.ANDROID_ON_DEVICE -> R.string.android_engine_platform
    RecognitionEngine.VOSK_DUAL -> R.string.android_engine_vosk_dual
    RecognitionEngine.VOSK_SINGLE -> R.string.android_engine_vosk_single
})

internal fun Context.panel(padding: Int = 16): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(padding), dp(padding), dp(padding), dp(padding))
}

internal fun Context.rounded(color: Int, radius: Int = 18) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = dp(radius).toFloat()
}

internal fun LinearLayout.space(size: Int = 8) {
    addView(View(context), LinearLayout.LayoutParams(1, context.dp(size)))
}

internal fun LinearLayout.label(text: CharSequence, size: Float = 20f, color: Int = ink, heading: Boolean = false): TextView {
    return TextView(context).apply {
        this.text = text
        textSize = size
        setTextColor(color)
        if (heading) {
            setTypeface(null, Typeface.BOLD)
            if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
        }
        this@label.addView(this)
    }
}

internal fun LinearLayout.action(
    text: CharSequence,
    background: Int = green,
    foreground: Int = Color.WHITE,
    onTap: () -> Unit,
): Button = Button(context).apply {
    this.text = text
    textSize = 20f
    isAllCaps = false
    minHeight = context.dp(64)
    setPadding(context.dp(16), context.dp(8), context.dp(16), context.dp(8))
    setTextColor(foreground)
    this.background = RippleDrawable(
        ColorStateList.valueOf(if (foreground == Color.WHITE) 0x33FFFFFF else 0x33000000),
        context.rounded(background, 14),
        null,
    )
    gravity = Gravity.CENTER
    setOnClickListener { onTap() }
    this@action.addView(this, LinearLayout.LayoutParams(-1, -2))
}
