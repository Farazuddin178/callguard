package org.callguard.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SetupReadinessTest {
    private val empty = ModelSetup(installed = false)
    private val ready = ModelSetup(installed = true)
    private val setup = SetupReadiness(false, AccessibilitySetup.NEEDED, OfflineModel.UNAVAILABLE, empty, empty)

    @Test fun ordersMicrophoneThenBoundAccessibilityThenSpeechThenAi() {
        assertEquals(SetupStep.MICROPHONE, setup.next)
        assertEquals(SetupStatus.NEEDED, setup.microphoneStatus)
        val microphoneReady = setup.copy(microphone = true)
        assertEquals(SetupStatus.DONE, microphoneReady.microphoneStatus)
        assertEquals(SetupStatus.NEEDED, microphoneReady.accessibilityStatus)
        assertEquals(SetupStep.ACCESSIBILITY, microphoneReady.next)
        val disconnected = microphoneReady.copy(accessibility = AccessibilitySetup.UNBOUND)
        assertEquals(SetupStatus.FAILED, disconnected.accessibilityStatus)
        assertEquals(SetupStep.ACCESSIBILITY, disconnected.guardBlocker)
        val bound = microphoneReady.copy(accessibility = AccessibilitySetup.BOUND)
        assertEquals(SetupStatus.DONE, bound.accessibilityStatus)
        assertEquals(SetupStep.SPEECH, bound.next)
        val speechReady = bound.copy(vosk = ready)
        assertEquals(SetupStep.AI, speechReady.next)
        assertNull(speechReady.guardBlocker)
        assertNull(speechReady.copy(ai = ready).next)
        val noBundle = speechReady.copy(ai = null)
        assertEquals(SetupStatus.UNAVAILABLE, noBundle.aiStatus)
        assertNull(noBundle.next)
    }

    @Test fun eitherSpeechEngineMakesTheSelectedLanguageReady() {
        val bound = setup.copy(microphone = true, accessibility = AccessibilitySetup.BOUND)
        val downloading = ModelSetup(installed = false, progress = 37)
        for (platform in OfflineModel.entries) {
            for (vosk in listOf(empty, downloading, ready)) {
                val result = bound.copy(platform = platform, vosk = vosk)
                val expected = if (platform == OfflineModel.INSTALLED || vosk.installed) SetupStatus.DONE
                    else if (vosk == downloading) SetupStatus.WORKING else SetupStatus.NEEDED
                assertEquals("$platform × $vosk", expected, result.speech)
                assertEquals(
                    if (expected == SetupStatus.DONE) null else SetupStep.SPEECH,
                    result.guardBlocker,
                )
            }
        }
    }

    @Test fun failedVoskStaysActionableWhenAndroidIsPendingAndCanRetry() {
        val failed = setup.copy(
            microphone = true, accessibility = AccessibilitySetup.BOUND,
            platform = OfflineModel.PENDING, vosk = ModelSetup(installed = false, failed = true),
        )
        assertEquals(SetupStatus.FAILED, failed.speech)
        assertEquals(SetupStep.SPEECH, failed.next)
        val retrying = failed.copy(vosk = ModelSetup(installed = false, progress = 0))
        assertEquals(SetupStatus.WORKING, retrying.speech)
        assertEquals(0, retrying.vosk.progress)
        assertEquals(SetupStatus.DONE, retrying.copy(platform = OfflineModel.INSTALLED).speech)
        assertEquals(SetupStep.AI, retrying.copy(vosk = ready).next)
    }

    @Test fun aiFailureAndRetryNeverBlockGuardWithSpeechReady() {
        val setup = setup.copy(microphone = true, accessibility = AccessibilitySetup.BOUND, vosk = ready)
        val failed = setup.copy(ai = ModelSetup(installed = false, failed = true))
        assertEquals(SetupStatus.FAILED, failed.aiStatus)
        assertEquals(SetupStep.AI, failed.next)
        val retry = failed.copy(ai = ModelSetup(installed = false, progress = 50))
        assertEquals(SetupStatus.WORKING, retry.aiStatus)
        assertNull(retry.guardBlocker)
        assertNull(retry.copy(ai = ready).next)
    }
}
