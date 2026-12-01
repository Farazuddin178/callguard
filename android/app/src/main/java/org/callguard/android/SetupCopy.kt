package org.callguard.android

internal fun SetupStep.blockerMessage(accessibility: AccessibilitySetup = AccessibilitySetup.BOUND) = when (this) {
    SetupStep.MICROPHONE -> R.string.android_setup_blocked_microphone
    SetupStep.ACCESSIBILITY -> if (accessibility == AccessibilitySetup.UNBOUND) R.string.android_setup_unbound
        else R.string.android_setup_blocked_accessibility
    SetupStep.SPEECH -> R.string.android_setup_blocked_speech
    SetupStep.AI -> R.string.android_setup_ai_unavailable
}
