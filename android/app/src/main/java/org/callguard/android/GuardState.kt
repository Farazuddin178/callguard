package org.callguard.android

internal const val SILENCE_MS = 60_000L
private const val WINDOW_CHARS = 2_400

internal enum class RiskLevel { SAFE, CAREFUL, SCAM_LIKELY }
internal enum class Overlay { HIDDEN, OFFER, PREPARING, LISTENING, AMBER, RED, RED_PILL, MODELS, MODEL_SETUP }
internal enum class SessionKind { CALL, PRACTICE }
internal enum class PhoneCallState { IDLE, RINGING, OFFHOOK }
internal data class Reason(val id: String, val explanation: String)
internal data class CallWindowReason(val window: Int, val explanation: String)
internal data class Risk(val score: Int, val level: RiskLevel, val rules: List<Reason>,
    val modelCategories: List<Reason> = emptyList(), val modelEscalated: Boolean = false,
    val callEvidence: List<CallWindowReason> = emptyList()) {
    val reasons: List<Reason> get() = if (callEvidence.isNotEmpty()) {
        callEvidence.mapIndexed { i, item -> Reason("call-window-$i", item.explanation) }
    } else if (modelEscalated) rules + modelCategories else rules.ifEmpty { modelCategories }
}

internal class GuardState {
    var inCall = false
        private set
    var kind: SessionKind? = null
        private set
    var ready = false
        private set
    private var localRisk: Risk? = null
    val risk: Risk? get() {
        val local = localRisk
        if (!cloudRed || local?.level == RiskLevel.SCAM_LIKELY) return local
        return local?.copy(score = 70, level = RiskLevel.SCAM_LIKELY) ?: Risk(70, RiskLevel.SCAM_LIKELY, emptyList())
    }
    var compactRed = false
        private set
    private var lastActivityAt = 0L
    private var cloudRed = false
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
        localRisk = null
        cloudRed = false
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
        val previous = localRisk
        if (previous?.callEvidence?.isNotEmpty() == true) return
        if (next.callEvidence.isNotEmpty()) {
            localRisk = next
            return
        }
        localRisk = if (previous == null) next else {
            val peak = if (next.score > previous.score) next else previous
            val escalation = next.takeIf { it.modelEscalated } ?: previous.takeIf { it.modelEscalated }
            peak.copy(rules = (previous.rules + next.rules).associateBy { it.id }.values.toList(),
                modelCategories = escalation?.modelCategories ?: peak.modelCategories,
                modelEscalated = escalation != null)
        }
    }

    fun cloudWarning() {
        if (kind != SessionKind.CALL || !ready) return
        cloudRed = true
    }

    fun clearCloudWarning() {
        cloudRed = false
        if (localRisk?.level != RiskLevel.SCAM_LIKELY) compactRed = false
    }

    fun stop(keepAlert: Boolean = false) {
        kind = null
        cloudRed = false
        ready = false
        lastActivityAt = 0L
        if (!keepAlert || risk?.level != RiskLevel.SCAM_LIKELY) {
            localRisk = null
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
    private val finals = ArrayDeque<Pair<Long, String>>()
    private var finalChars = 0
    private var partial = ""
    private var partialAt = 0L

    fun receive(text: String, isFinal: Boolean, at: Long = 0): Boolean {
        val words = text.trim().takeLast(WINDOW_CHARS)
        val before = text()
        while (finals.isNotEmpty() && at - finals.first().first > SILENCE_MS) {
            finalChars -= finals.removeFirst().second.length + 1
        }
        if (isFinal) {
            if (words.isNotEmpty()) {
                finals.addLast(at to words)
                finalChars += words.length + 1
                while (finals.size > 1 && finalChars - finals.first().second.length - 1 >= WINDOW_CHARS) {
                    finalChars -= finals.removeFirst().second.length + 1
                }
            }
            partial = ""
        } else {
            partial = words
            partialAt = at
        }
        return before != text()
    }

    fun text(at: Long = 0): String = (finals.filter { at - it.first <= SILENCE_MS }.map { it.second } +
        partial.takeIf { at - partialAt <= SILENCE_MS }.orEmpty()).joinToString(" ").trim().takeLast(WINDOW_CHARS)

    fun clear() {
        finals.clear()
        finalChars = 0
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

internal class ScoreThrottle(private val intervalMs: () -> Long = { 250 }) {
    constructor(intervalMs: Long) : this({ intervalMs })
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
        if (!dirty || busy) null else lastStart?.let { (intervalMs() - (now - it)).coerceAtLeast(0) } ?: 0L

    fun finished() {
        busy = false
    }

    fun clear() {
        lastStart = null
        busy = false
        dirty = false
    }
}
