package org.callguard.android

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.abs

internal class CallOverlay(private val service: CallGuardAccessibilityService) {
    enum class Action { GUARD, STOP, SHOW_CALL, SHOW_WARNING, HUNG_UP, DIAL, FAMILY, SETUP, FIX_SETUP, ASK_AI }

    private data class Content(
        val overlay: Overlay,
        val language: CallLanguage,
        val reasons: List<Reason>,
        val modelReasons: Boolean,
        val microphone: Boolean,
        val inCall: Boolean,
        val practice: Boolean,
        val voiceUnavailable: Boolean,
        val family: Boolean,
        val hearing: HearingStatus,
        val engine: RecognitionEngine?,
        val setupAfterCall: Boolean,
        val practiceMs: Long?,
        val cloudEnabled: Boolean,
        val cloudPending: Boolean,
        val cloudMessage: String?,
        val startIssue: Int?,
    )

    private val windows = requireNotNull(service.getSystemService(WindowManager::class.java))
    private var current: Content? = null
    private var container: FrameLayout? = null
    private var liveWords: TextView? = null
    private var x = service.dp(12)
    private var y = service.dp(40)

    fun show(
        overlay: Overlay, language: CallLanguage, risk: Risk?, microphone: Boolean, inCall: Boolean,
        practice: Boolean, voiceUnavailable: Boolean, family: Boolean,
        hearing: HearingStatus, setupAfterCall: Boolean, engine: RecognitionEngine?,
        preview: List<PillWords>, practiceMs: Long?,
        cloudEnabled: Boolean, cloudPending: Boolean, cloudMessage: String?,
        startIssue: Int?,
    ): Boolean {
        if (overlay == Overlay.HIDDEN) {
            remove()
            return true
        }
        val reasons = when (overlay) {
            Overlay.AMBER -> risk?.reasons.orEmpty().take(1)
            Overlay.RED -> risk?.reasons.orEmpty()
            else -> emptyList()
        }
        val content = Content(overlay, language, reasons, risk?.rules?.isEmpty() == true,
            microphone, inCall, practice, voiceUnavailable, family,
            hearing, engine, setupAfterCall, practiceMs, cloudEnabled, cloudPending, cloudMessage, startIssue)
        if (content == current) {
            showWords(preview)
            return true
        }
        val context = service.localized(language)
        val full = overlay == Overlay.RED
        val frame = container ?: FrameLayout(service)
        val params = layout(full, controls = overlay == Overlay.RED_PILL, secure = microphone)
        return runCatching {
            clearWords()
            liveWords = null
            val view = if (full) redScreen(context, content) else compact(context, content)
            frame.removeAllViews()
            frame.addView(view, FrameLayout.LayoutParams(-1, if (full) -1 else -2))
            if (container == null) {
                windows.addView(frame, params)
                container = frame
            } else windows.updateViewLayout(frame, params)
            showWords(preview)
            val announce = overlay in listOf(Overlay.LISTENING, Overlay.AMBER, Overlay.RED) &&
                current?.overlay != overlay
            current = content
            if (announce) frame.sendAccessibilityEvent(android.view.accessibility.AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED)
            true
        }.getOrDefault(false)
    }

    private fun layout(full: Boolean, controls: Boolean = false, secure: Boolean = false) = WindowManager.LayoutParams(
        if (full) -1 else minOf(service.dp(344), service.resources.displayMetrics.widthPixels - service.dp(24)),
        if (full) -1 else -2,
        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
            (if (secure) WindowManager.LayoutParams.FLAG_SECURE else 0),
        PixelFormat.TRANSLUCENT,
    ).apply {
        gravity = Gravity.TOP or Gravity.LEFT
        if (!full) {
            this.x = this@CallOverlay.x.coerceAtMost(
                (service.resources.displayMetrics.widthPixels - width).coerceAtLeast(0)
            )
            this.y = (if (controls) service.dp(12) else this@CallOverlay.y).coerceAtMost(
                (service.resources.displayMetrics.heightPixels - service.dp(260)).coerceAtLeast(0)
            )
        }
    }

    private fun compact(context: Context, c: Content): View {
        val panel = context.panel(if (c.overlay == Overlay.OFFER) 0 else 12)
        if (c.overlay == Overlay.OFFER) {
            drag(panel.action(context.getString(R.string.guard)) { service.overlayAction(Action.GUARD) })
            return panel
        }
        if (c.overlay == Overlay.MODEL_SETUP) {
            panel.background = context.rounded(paper)
            panel.overlayButton(R.string.android_open_language_setup, Action.SETUP, green, Color.WHITE)
            panel.overlayButton(R.string.close, Action.STOP, paper, ink)
            return panel
        }
        if (c.overlay == Overlay.MODELS) {
            val reason = requireNotNull(c.startIssue)
            panel.background = context.rounded(paper)
            panel.label(context.getString(reason))
            val setupRequired = reason == SetupStep.MICROPHONE.blockerMessage() || reason == SetupStep.SPEECH.blockerMessage()
            if (setupRequired) panel.overlayButton(R.string.android_setup_open, Action.FIX_SETUP, green, Color.WHITE)
            else panel.overlayButton(R.string.android_setup_retry, Action.GUARD, green, Color.WHITE)
            panel.overlayButton(R.string.close, Action.STOP, paper, ink)
            return panel
        }

        val alert = c.overlay == Overlay.AMBER || c.overlay == Overlay.RED_PILL
        val background = when (c.overlay) {
            Overlay.AMBER -> amber
            Overlay.RED_PILL -> red
            else -> paper
        }
        val foreground = if (c.overlay == Overlay.RED_PILL) Color.WHITE else ink
        panel.background = context.rounded(background)
        if (c.microphone) panel.microphonePill(c.overlay == Overlay.RED_PILL)
        if (c.cloudPending) panel.label(context.getString(R.string.android_cloud_pending), color = foreground)
        if (c.microphone || c.overlay == Overlay.PREPARING) {
            panel.overlayButton(R.string.stop, Action.STOP,
                if (c.overlay == Overlay.RED_PILL) Color.WHITE else green,
                if (c.overlay == Overlay.RED_PILL) red else Color.WHITE)
        }
        // As the last child of the wrap-content panel, the scroll view gets only the remaining height.
        val details = context.panel(0)
        panel.addView(ScrollView(context).apply { addView(details) }, LinearLayout.LayoutParams(-1, -2))
        details.cloudOpinion(c, foreground, background)
        if (c.overlay == Overlay.PREPARING) details.label(context.getString(R.string.preparing), color = foreground)
        if (c.hearing.active.isNotEmpty()) {
            details.label(context.getString(R.string.android_hearing, context.languageList(c.hearing.active)),
                color = foreground, heading = true)
        }
        c.engine?.let { details.label(context.engineName(it), color = foreground) }
        if (alert) {
            val status = if (c.overlay == Overlay.AMBER) R.string.careful else R.string.scam_likely
            details.label(context.getString(status), color = foreground, heading = true)
        }
        if (c.overlay == Overlay.RED_PILL) {
            details.overlayButton(R.string.android_show_warning, Action.SHOW_WARNING, Color.WHITE, red)
        }
        if (c.microphone) {
            liveWords = LiveWordsView(context).apply {
                textSize = 22f
                setTextColor(foreground)
                maxLines = 4
                ellipsize = android.text.TextUtils.TruncateAt.END
                isSaveEnabled = false
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
                if (Build.VERSION.SDK_INT >= 29) {
                    importantForContentCapture = View.IMPORTANT_FOR_CONTENT_CAPTURE_NO
                }
                visibility = View.GONE
            }
            details.addView(liveWords)
        }
        details.modelStatus(c, foreground)
        c.reasons.firstOrNull()?.let {
            details.space()
            details.label(it.explanation, color = foreground)
        }
        return panel
    }

    private fun LinearLayout.modelStatus(c: Content, foreground: Int) {
        val context = context
        val missing = c.hearing.missing
        when {
            missing.isNotEmpty() -> {
                label(context.getString(R.string.android_models_missing, context.languageList(missing)),
                    color = foreground)
                if (c.hearing.active.isEmpty()) label(context.getString(R.string.android_no_recognition), color = foreground)
            }
            c.hearing.englishPaused -> label(context.getString(R.string.android_recognizer_limited), color = foreground)
            c.inCall && c.language == CallLanguage.EN && c.microphone ->
                label(context.getString(R.string.android_english_only), color = foreground)
        }
        val canFix = c.inCall && (missing.isNotEmpty() || c.microphone && c.language == CallLanguage.EN)
        if (canFix && c.setupAfterCall) label(context.getString(R.string.android_setup_queued), color = foreground)
        else if (canFix) panelSetupButton(c.overlay == Overlay.RED_PILL)
    }

    private fun LinearLayout.panelSetupButton(onRed: Boolean) {
        overlayButton(R.string.android_setup_after_call, Action.SETUP,
            if (onRed) Color.WHITE else green, if (onRed) red else Color.WHITE)
    }

    private fun showWords(preview: List<PillWords>) {
        val view = liveWords ?: return
        val words = preview.joinToString("\n") {
            view.context.getString(R.string.android_live_words, view.context.languageName(it.language), it.words)
        }
        if (view.text.toString() != words) view.text = words
        view.visibility = if (words.isEmpty()) View.GONE else View.VISIBLE
    }

    fun clearWords() {
        liveWords?.let {
            it.text = ""
            it.visibility = View.GONE
        }
    }

    private fun redScreen(context: Context, c: Content): View {
        val outer = context.panel(16).apply {
            setBackgroundColor(red)
            isClickable = true
            if (Build.VERSION.SDK_INT >= 28) accessibilityPaneTitle = context.getString(R.string.scam_likely)
        }
        if (c.microphone) outer.microphonePill(onRed = true)
        if (c.cloudPending) outer.label(context.getString(R.string.android_cloud_pending), color = Color.WHITE)
        val scroll = ScrollView(context).apply { isFillViewport = true }
        outer.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        val panel = context.panel(8)
        scroll.addView(panel)
        panel.label(context.getString(R.string.scam_likely), 23f, Color.WHITE)
        panel.label(context.getString(R.string.hang_up), 38f, Color.WHITE, true)
        c.engine?.let { panel.label(context.engineName(it), color = Color.WHITE) }
        c.practiceMs?.let { panel.label(context.getString(R.string.android_practice_warning_time,
            it / 1000.0), color = Color.WHITE) }
        if (c.inCall) panel.overlayButton(R.string.android_show_call, Action.SHOW_CALL, Color.WHITE, red)
        panel.cloudOpinion(c, Color.WHITE, red)

        val reasons = c.reasons
        if (reasons.isNotEmpty()) {
            panel.space(16)
            val heading = if (c.modelReasons) R.string.model_reasons else R.string.reasons
            panel.label(context.getString(heading), 22f, Color.WHITE, true)
            reasons.forEach {
                panel.space()
                panel.label(it.explanation, color = Color.WHITE)
            }
        }
        if (c.voiceUnavailable) {
            panel.space()
            panel.label(context.getString(R.string.android_voice_unavailable), color = Color.WHITE)
        }
        if (!c.practice) {
            panel.space(16)
            panel.label(context.getString(R.string.android_dial_help), color = Color.WHITE)
            panel.overlayButton(R.string.call_1930, Action.DIAL, Color.WHITE, red)
            if (!c.inCall && c.family) {
                panel.overlayButton(R.string.android_family_open, Action.FAMILY, Color.WHITE, red)
            }
        }
        panel.overlayButton(if (c.practice) R.string.close else R.string.hung_up, Action.HUNG_UP, Color.WHITE, red)
        if (c.microphone) outer.overlayButton(R.string.stop, Action.STOP, Color.WHITE, red)
        return outer
    }

    private fun LinearLayout.cloudOpinion(c: Content, foreground: Int, background: Int) {
        c.cloudMessage?.let { label(context.getString(R.string.android_cloud_reason) + " " + it, color = foreground) }
        if (c.cloudEnabled) action(context.getString(R.string.android_cloud_ask),
            foreground = foreground, background = background) { service.overlayAction(Action.ASK_AI) }
            .apply { isEnabled = !c.cloudPending }
    }

    private fun LinearLayout.overlayButton(label: Int, event: Action, background: Int, foreground: Int) {
        space()
        action(context.getString(label), background, foreground) { service.overlayAction(event) }
    }

    private fun LinearLayout.microphonePill(onRed: Boolean) {
        val foreground = if (onRed) red else Color.WHITE
        val background = if (onRed) Color.WHITE else green
        label(context.getString(R.string.android_mic_on), color = foreground, heading = true).apply {
            this.background = context.rounded(background, 22)
            setPadding(context.dp(12), context.dp(6), context.dp(12), context.dp(6))
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun drag(view: View) {
        val slop = ViewConfiguration.get(service).scaledTouchSlop
        var downX = 0f
        var downY = 0f
        var originalX = 0
        var originalY = 0
        var dragging = false
        view.setOnTouchListener { target, event ->
            val frame = container
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX
                    downY = event.rawY
                    val p = frame?.layoutParams as? WindowManager.LayoutParams
                    originalX = p?.x ?: x
                    originalY = p?.y ?: y
                    dragging = false
                    target.isPressed = true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - downX).toInt()
                    val dy = (event.rawY - downY).toInt()
                    if (abs(dx) > slop || abs(dy) > slop) dragging = true
                    if (dragging && frame != null) {
                        target.isPressed = false
                        val metrics = service.resources.displayMetrics
                        x = (originalX + dx).coerceIn(0, (metrics.widthPixels - frame.width).coerceAtLeast(0))
                        y = (originalY + dy).coerceIn(0, (metrics.heightPixels - service.dp(260)).coerceAtLeast(0))
                        runCatching { windows.updateViewLayout(frame, layout(full = false)) }
                    }
                }
                MotionEvent.ACTION_UP -> {
                    target.isPressed = false
                    if (!dragging) target.performClick()
                }
                MotionEvent.ACTION_CANCEL -> target.isPressed = false
            }
            true
        }
    }

    fun remove() {
        clearWords()
        liveWords = null
        container?.let { runCatching { windows.removeViewImmediate(it) } }
        container = null
        current = null
    }

    fun invalidateLayout() {
        current = null
    }
}

/** The spoken excerpt is visual only, even if a service requests normally excluded views. */
private class LiveWordsView(context: Context) : TextView(context) {
    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        info.text = null
    }

    override fun dispatchPopulateAccessibilityEvent(event: AccessibilityEvent) = false

    override fun sendAccessibilityEvent(eventType: Int) = Unit
}
