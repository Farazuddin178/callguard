package org.callguard.android

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class SetupReadinessReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != "org.callguard.android.debug.READINESS" || !isOrderedBroadcast) return
        val tag = intent.getStringExtra("lang")
        val language = if (tag == null) NativeSettings.language(context)
            else CallLanguage.entries.firstOrNull { it.tag == tag } ?: return
        val pending = goAsync()
        checkOfflineModel(context, language) { platform ->
            try {
                val setup = MainActivity.readiness(context, language, platform, SemanticBundle.fromApk(context))
                val practice = CallGuardAccessibilityService.instance?.practiceAvailable() == true
                pending.resultData = listOf(
                    "lang=${language.tag}",
                    "microphone=${setup.microphoneStatus}",
                    "accessibility=${setup.accessibility}",
                    "speech=${setup.speech}",
                    "platform=${setup.platform}",
                    "vosk=${setup.vosk.status}",
                    "voskPercent=${setup.vosk.progress ?: -1}",
                    "ai=${setup.aiStatus}",
                    "aiPercent=${setup.ai?.progress ?: -1}",
                    "practice=$practice",
                ).joinToString(",")
            } finally {
                pending.finish()
            }
        }
    }
}
