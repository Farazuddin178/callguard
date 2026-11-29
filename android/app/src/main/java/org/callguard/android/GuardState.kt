package org.callguard.android

internal const val SILENCE_MS = 60_000L
private const val WINDOW_CHARS = 2_400

internal enum class RiskLevel { SAFE, CAREFUL, SCAM_LIKELY }
internal enum class Overlay { HIDDEN, OFFER, PREPARING, LISTENING, AMBER, RED, RED_PILL, MODELS, MODEL_SETUP }
internal enum class SessionKind { CALL, PRACTICE }
internal enum class PhoneCallState { IDLE, RINGING, OFFHOOK }
internal data class Reason(val id: String, val explanation: String)
internal data class Risk(val score: Int, val level: RiskLevel, val rules: List<Reason>)

internal class GuardState {
    var inCall = false
        private set
    var kind: SessionKind? = null
        private set
    var ready = false
        private set
    var risk: Risk? = null
        private set
    var compactRed = false
        private set
    private var lastActivityAt = 0L
    private val phoneStates = mutableMapOf<Int, PhoneCallState>()
    private val canGuardCall get() = inCall && (phoneStates.isEmpty() ||
        phoneStates.values.any { it == PhoneCallState.OFFHOOK } &&
        PhoneCallState.RINGING !in phoneStates.values)

    fun phoneState(subscription: Int, next: PhoneCallState): Boolean {
        val previous = phoneStates.put(subscription, next)
        if (previous == next || previous == null && next == PhoneCallState.IDLE) return false
        val ended = next == PhoneCallState.IDLE && phoneStates.values.all { it == PhoneCallState.IDLE }
        stop(keepAlert = ended && kind != SessionKind.PRACTICE)
        return true
    }

    fun clearPhoneStates() = phoneStates.clear()

    fun updateCall(active: Boolean) {
        inCall = active
        if (active && kind == SessionKind.PRACTICE || !active && kind == SessionKind.CALL) {
            stop(keepAlert = !active)
        }
    }

    fun tap(kind: SessionKind, now: Long): Boolean {
        if (this.kind != null || if (kind == SessionKind.CALL) !canGuardCall else inCall) return false
        risk = null
        compactRed = false
        this.kind = kind
        lastActivityAt = now
        return true
    }

    fun microphoneStarted(now: Long) {
        if (kind == null) return
        ready = true
        lastActivityAt = now
    }

    fun soundActivity(now: Long) {
        if (ready) lastActivityAt = maxOf(lastActivityAt, now)
    }

    fun checkSilence(now: Long): Boolean {
        if (!ready || now - lastActivityAt < SILENCE_MS) return false
        stop(keepAlert = kind == SessionKind.CALL)
        return true
    }

    fun scored(next: Risk) {
        if (kind == null) return
        val previous = risk
        risk = if (previous == null) next else {
            val peak = if (next.score > previous.score) next else previous
            peak.copy(rules = (previous.rules + next.rules).associateBy { it.id }.values.toList())
        }
    }

    fun stop(keepAlert: Boolean = false) {
        kind = null
        ready = false
        lastActivityAt = 0L
        if (!keepAlert || risk?.level != RiskLevel.SCAM_LIKELY) {
            risk = null
            compactRed = false
        }
    }

    fun showCallControls(show: Boolean) {
        compactRed = show
    }

    fun overlay(canOffer: Boolean): Overlay = when {
        risk?.level == RiskLevel.SCAM_LIKELY -> if (compactRed) Overlay.RED_PILL else Overlay.RED
        kind != null && !ready -> Overlay.PREPARING
        kind != null && risk?.level == RiskLevel.CAREFUL -> Overlay.AMBER
        kind != null -> Overlay.LISTENING
        canGuardCall && canOffer -> Overlay.OFFER
        else -> Overlay.HIDDEN
    }
}

internal class SpeechWindow {
    private var finals = ""
    private var partial = ""

    fun receive(text: String, isFinal: Boolean): Boolean {
        val words = text.trim().takeLast(WINDOW_CHARS)
        if (isFinal) {
            if (words.isEmpty() && partial.isEmpty()) return false
            val before = text()
            finals = ("$finals $words").trim().takeLast(WINDOW_CHARS)
            partial = ""
            return before != text()
        } else {
            if (words == partial) return false
            partial = words
        }
        return true
    }

    fun text(): String = ("$finals $partial").trim().takeLast(WINDOW_CHARS)

    fun clear() {
        finals = ""
        partial = ""
    }
}

internal class PcmChunk(capacity: Int) : AutoCloseable {
    val samples = ShortArray(capacity)

    fun <T> consume(action: (ShortArray) -> T): T = try {
        action(samples)
    } finally {
        close()
    }

    override fun close() {
        samples.fill(0)
    }
}

internal class ScoreThrottle(private val intervalMs: Long = 250) {
    private var lastStart: Long? = null
    private var busy = false
    private var dirty = false

    fun changed() {
        dirty = true
    }

    fun take(now: Long): Boolean {
        if (remaining(now) != 0L) return false
        lastStart = now
        busy = true
        dirty = false
        return true
    }

    fun remaining(now: Long): Long? =
        if (!dirty || busy) null else lastStart?.let { (intervalMs - (now - it)).coerceAtLeast(0) } ?: 0L

    fun finished() {
        busy = false
    }

    fun clear() {
        lastStart = null
        busy = false
        dirty = false
    }
}
