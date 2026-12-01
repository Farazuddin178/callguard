package org.callguard.android

internal enum class AccessibilitySetup { NEEDED, UNBOUND, BOUND }
internal enum class SetupStep { MICROPHONE, ACCESSIBILITY, SPEECH, AI }
internal enum class SetupStatus { DONE, NEEDED, WORKING, FAILED, UNAVAILABLE }

internal data class ModelSetup(val installed: Boolean, val progress: Int? = null, val failed: Boolean = false) {
    val status: SetupStatus get() = when {
        installed -> SetupStatus.DONE
        progress != null -> SetupStatus.WORKING
        failed -> SetupStatus.FAILED
        else -> SetupStatus.NEEDED
    }
}

internal data class SetupReadiness(
    val microphone: Boolean,
    val accessibility: AccessibilitySetup,
    val platform: OfflineModel,
    val vosk: ModelSetup,
    val ai: ModelSetup?,
) {
    val microphoneStatus get() = if (microphone) SetupStatus.DONE else SetupStatus.NEEDED
    val accessibilityStatus get() = when (accessibility) {
        AccessibilitySetup.BOUND -> SetupStatus.DONE
        AccessibilitySetup.UNBOUND -> SetupStatus.FAILED
        AccessibilitySetup.NEEDED -> SetupStatus.NEEDED
    }
    val speech get() = if (platform == OfflineModel.INSTALLED) SetupStatus.DONE else vosk.status
    val aiStatus get() = ai?.status ?: SetupStatus.UNAVAILABLE
    val guardBlocker: SetupStep? get() = when {
        !microphone -> SetupStep.MICROPHONE
        accessibility != AccessibilitySetup.BOUND -> SetupStep.ACCESSIBILITY
        speech != SetupStatus.DONE -> SetupStep.SPEECH
        else -> null
    }
    val next: SetupStep? get() = guardBlocker ?: SetupStep.AI.takeIf {
        aiStatus != SetupStatus.DONE && aiStatus != SetupStatus.UNAVAILABLE
    }
}
