package org.callguard.android

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.telephony.PhoneStateListener
import android.telephony.SubscriptionManager
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager

/** Observe each active SIM without collecting phone numbers or inspecting the call screen. */
internal class PhoneCallMonitor(
    private val context: Context,
    private val changed: (Int, PhoneCallState) -> Unit,
    private val reset: () -> Unit,
) : AutoCloseable {
    private var subscriptions: List<Int>? = null
    private var nextRefresh = 0L
    private val removals = mutableListOf<() -> Unit>()

    @SuppressLint("MissingPermission")
    fun update() {
        if (!NativeSettings.phonePermission(context)) {
            close()
            return
        }
        val now = SystemClock.elapsedRealtime()
        if (now < nextRefresh) return
        val manager = context.getSystemService(TelephonyManager::class.java) ?: return
        val active = runCatching {
            context.getSystemService(SubscriptionManager::class.java)
                ?.activeSubscriptionInfoList.orEmpty().map { it.subscriptionId }.sorted()
        }.getOrDefault(emptyList()).ifEmpty { listOf(SubscriptionManager.INVALID_SUBSCRIPTION_ID) }
        if (active == subscriptions) {
            nextRefresh = now + 5_000
            return
        }
        close()
        nextRefresh = now + 5_000
        subscriptions = active
        for (subscription in active) {
            val line = if (subscription == SubscriptionManager.INVALID_SUBSCRIPTION_ID) manager
                else manager.createForSubscriptionId(subscription)
            runCatching {
                removals += if (Build.VERSION.SDK_INT >= 31) observe(line, subscription)
                    else observeLegacy(line, subscription)
            }
        }
    }

    private fun dispatch(subscription: Int, state: Int) {
        val next = when (state) {
            TelephonyManager.CALL_STATE_RINGING -> PhoneCallState.RINGING
            TelephonyManager.CALL_STATE_OFFHOOK -> PhoneCallState.OFFHOOK
            TelephonyManager.CALL_STATE_IDLE -> PhoneCallState.IDLE
            else -> return
        }
        changed(subscription, next)
    }

    @android.annotation.TargetApi(31)
    @SuppressLint("MissingPermission")
    private fun observe(line: TelephonyManager, subscription: Int): () -> Unit {
        var listening = true
        val callback = object : TelephonyCallback(), TelephonyCallback.CallStateListener {
            override fun onCallStateChanged(state: Int) {
                if (listening) dispatch(subscription, state)
            }
        }
        line.registerTelephonyCallback(context.mainExecutor, callback)
        return {
            listening = false
            line.unregisterTelephonyCallback(callback)
        }
    }

    @Suppress("DEPRECATION")
    @SuppressLint("MissingPermission")
    private fun observeLegacy(line: TelephonyManager, subscription: Int): () -> Unit {
        var listening = true
        val listener = object : PhoneStateListener() {
            override fun onCallStateChanged(state: Int, phoneNumber: String?) {
                if (listening) dispatch(subscription, state)
            }
        }
        line.listen(listener, PhoneStateListener.LISTEN_CALL_STATE)
        return {
            listening = false
            line.listen(listener, PhoneStateListener.LISTEN_NONE)
        }
    }

    override fun close() {
        nextRefresh = 0
        if (subscriptions == null) return
        subscriptions = null
        removals.forEach { runCatching(it) }
        removals.clear()
        reset()
    }
}
