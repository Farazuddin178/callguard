package org.callguard.android

import org.junit.Assert.*
import org.junit.Test

class GuardStateTest {
    @Test fun escalatedWarningKeepsBothRuleAndModelReasons() {
        val rule = Reason("official-impersonation", "Claims to be police")
        val tactic = Reason("isolation", "Keeping the call private")
        assertEquals(listOf(rule, tactic),
            Risk(70, RiskLevel.SCAM_LIKELY, listOf(rule), listOf(tactic), true).reasons)
        val state = GuardState()
        state.tap(SessionKind.PRACTICE, 0)
        state.scored(Risk(70, RiskLevel.SCAM_LIKELY, emptyList(), listOf(tactic), true))
        state.scored(Risk(80, RiskLevel.SCAM_LIKELY, listOf(rule)))
        assertEquals(80, state.risk?.score)
        assertEquals(listOf(rule, tactic), state.risk?.reasons)
    }

    @Test fun semanticReasonsExplainModelWarningsUntilRuleReasonsAreAvailable() {
        val modelReason = Reason("impersonation", "Fake police")
        val ruleReason = Reason("official-impersonation", "Claims to be police")
        val state = GuardState()
        state.tap(SessionKind.PRACTICE, 0)
        state.microphoneStarted(0)
        val modelRisk = Risk(83, RiskLevel.SCAM_LIKELY, emptyList(), listOf(modelReason))
        state.scored(modelRisk)
        assertEquals(listOf(modelReason), state.risk?.reasons)
        state.scored(Risk(45, RiskLevel.CAREFUL, listOf(ruleReason)))
        assertEquals(listOf(ruleReason), state.risk?.reasons)
        assertEquals(RiskLevel.SCAM_LIKELY, state.risk?.level)
    }

    @Test fun semanticThrottleUsesLatestRevisionAndWaitsForThePreviousInference() {
        var interval = 250L
        val throttle = ScoreThrottle { interval }
        throttle.changed()
        assertTrue(throttle.take(0))
        interval = 500L
        throttle.changed()
        assertNull(throttle.remaining(400))
        throttle.finished()
        assertEquals(100L, throttle.remaining(400))
        assertTrue(throttle.take(500))
    }

    private val risk = Risk(80, RiskLevel.SCAM_LIKELY, listOf(Reason("example", "Reason")))

    @Test fun callOffersGuardAndOnlyTapCanStartListening() {
        val state = GuardState()
        assertFalse(state.tap(SessionKind.CALL, 0))
        state.updateCall(true)
        assertEquals(Overlay.OFFER, state.overlay(true))
        assertEquals(Overlay.HIDDEN, state.overlay(false))
        state.microphoneStarted(100)
        assertFalse(state.ready)
        assertNull(state.kind)
        assertTrue(state.tap(SessionKind.CALL, 100))
        assertFalse(state.tap(SessionKind.CALL, 100))
        assertEquals(Overlay.PREPARING, state.overlay(true))
        state.microphoneStarted(200)
        assertEquals(Overlay.LISTENING, state.overlay(true))
    }

    @Test fun stopAndCallEndRequireAnotherTap() {
        val state = GuardState()
        state.updateCall(true)
        state.tap(SessionKind.CALL, 100)
        state.microphoneStarted(200)
        state.stop()
        assertFalse(state.ready)
        assertEquals(Overlay.OFFER, state.overlay(true))
        state.tap(SessionKind.CALL, 300)
        state.microphoneStarted(400)
        state.scored(risk)
        state.updateCall(false)
        assertFalse(state.ready)
        assertNull(state.kind)
        assertEquals(Overlay.RED, state.overlay(true))
        assertEquals(risk, state.risk)
        state.stop()
        assertEquals(Overlay.HIDDEN, state.overlay(true))
    }

    @Test fun callWaitingStopsCaptureEvenWhenAudioModeStaysInCall() {
        val state = GuardState()
        state.updateCall(true)
        state.phoneState(1, PhoneCallState.OFFHOOK)
        assertTrue(state.tap(SessionKind.CALL, 100))
        state.microphoneStarted(200)
        state.scored(risk)
        assertFalse(state.phoneState(1, PhoneCallState.OFFHOOK))
        assertTrue(state.phoneState(1, PhoneCallState.RINGING))
        assertNull(state.kind)
        assertFalse(state.ready)
        assertNull(state.risk)
        assertEquals(Overlay.HIDDEN, state.overlay(true))
        assertFalse(state.tap(SessionKind.CALL, 300))
        state.phoneState(1, PhoneCallState.OFFHOOK)
        state.updateCall(true)
        assertEquals(Overlay.OFFER, state.overlay(true))
        assertTrue(state.tap(SessionKind.CALL, 400))
        assertTrue(state.phoneState(2, PhoneCallState.OFFHOOK))
        assertNull(state.kind)
    }

    @Test fun telephonyCanEndCaptureAndIdentifyTheNextCallBeforeAudioModeChanges() {
        val state = GuardState()
        state.updateCall(true)
        state.phoneState(1, PhoneCallState.OFFHOOK)
        assertTrue(state.tap(SessionKind.CALL, 100))
        state.microphoneStarted(200)
        state.scored(risk)
        assertTrue(state.phoneState(1, PhoneCallState.IDLE))
        assertNull(state.kind)
        assertEquals(risk, state.risk)
        assertFalse(state.tap(SessionKind.CALL, 300))
        assertTrue(state.phoneState(1, PhoneCallState.OFFHOOK))
        assertNull(state.risk)
        assertEquals(Overlay.OFFER, state.overlay(true))
        assertNull(state.kind)
    }

    @Test fun pcmActivityExtendsTheSilenceTimerWithoutRecognition() {
        val state = GuardState()
        state.updateCall(true)
        state.tap(SessionKind.CALL, 100)
        assertFalse(state.checkSilence(60_100))
        state.microphoneStarted(60_200)
        val activity = PcmActivity()
        activity.receive(ShortArray(320) { if (it % 2 == 0) 600 else -600 }, 320, 100_000)
        activity.receive(ShortArray(320) { if (it % 2 == 0) 1_040 else 960 }, 320, 150_000)
        activity.receive(ShortArray(320), 320, 159_000)
        assertEquals(100_000L, activity.lastAt)
        state.soundActivity(activity.lastAt)
        assertFalse(state.checkSilence(159_999))
        assertTrue(state.checkSilence(160_000))
        assertNull(state.kind)
        assertFalse(state.ready)
        activity.clear()
        assertEquals(0L, activity.lastAt)
    }

    @Test fun warningCanRevealCallControlsAndAlertKeepsReasonsAtPeak() {
        val state = GuardState()
        state.updateCall(true)
        state.tap(SessionKind.CALL, 100)
        state.microphoneStarted(200)
        state.scored(Risk(35, RiskLevel.CAREFUL, listOf(Reason("first", "First reason"))))
        assertEquals(Overlay.AMBER, state.overlay(true))
        state.scored(risk)
        state.scored(Risk(0, RiskLevel.SAFE, emptyList()))
        assertEquals(Overlay.RED, state.overlay(true))
        assertEquals(80, state.risk?.score)
        assertEquals(listOf("first", "example"), state.risk?.rules?.map { it.id })
        state.showCallControls(true)
        assertEquals(Overlay.RED_PILL, state.overlay(true))
        state.stop()
        assertNull(state.risk)
    }

    @Test fun practiceNeedsATapAndCannotContinueIntoACall() {
        val state = GuardState()
        assertTrue(state.tap(SessionKind.PRACTICE, 100))
        state.microphoneStarted(200)
        state.updateCall(true)
        assertNull(state.kind)
        assertEquals(Overlay.OFFER, state.overlay(true))
        assertFalse(state.tap(SessionKind.PRACTICE, 300))
    }

    @Test fun clearingTheRollingBufferDropsFinalAndPartialText() {
        val window = SpeechWindow()
        window.receive("one", true)
        window.receive("tw", false)
        window.receive("two", true)
        window.receive("thr", false)
        assertEquals("one two thr", window.text())
        window.clear()
        assertEquals("", window.text())
        window.receive("a".repeat(2500), true)
        window.receive("next", false)
        assertEquals(2400, window.text().length)
        window.clear()
        assertEquals("", window.text())
    }

    @Test fun scorerCoalescesChangesAndDoesNotOverlapRequests() {
        val gate = ScoreThrottle()
        assertFalse(gate.take(0))
        gate.changed()
        assertTrue(gate.take(100))
        gate.changed()
        assertFalse(gate.take(500))
        gate.finished()
        assertFalse(gate.take(349))
        assertTrue(gate.take(350))
        gate.clear()
        assertFalse(gate.take(351))
        gate.changed()
        assertTrue(gate.take(351))
    }

    @Test fun pcmIsZeroedAfterRecognitionFailureAndClose() {
        val chunk = PcmChunk(8)
        chunk.samples.fill(32)
        assertEquals(32.toShort(), chunk.consume { it.first() })
        assertArrayEquals(ShortArray(8), chunk.samples)
        chunk.samples.fill(32)
        assertThrows(IllegalStateException::class.java) {
            chunk.consume { error("recognizer failure") }
        }
        assertArrayEquals(ShortArray(8), chunk.samples)
        chunk.samples.fill(32)
        chunk.close()
        assertArrayEquals(ShortArray(8), chunk.samples)
    }
}
