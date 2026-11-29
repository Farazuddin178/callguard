package org.callguard.android

import android.content.Context
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONObject
import org.json.JSONArray
import org.json.JSONTokener
import java.util.concurrent.Executor

internal class ScoreEngine(private val context: Context) : AutoCloseable {
    private val main: Executor = context.mainExecutorCompat()
    private var sandbox: JavaScriptSandbox? = null
    private var isolate: JavaScriptIsolate? = null
    private var webView: WebView? = null
    private var closed = false

    fun open(bundle: String, ready: (Boolean) -> Unit) {
        try {
            if (JavaScriptSandbox.isSupported()) {
                val future = JavaScriptSandbox.createConnectedInstanceAsync(context)
                watch(future) { connected ->
                    if (closed) {
                        connected?.close()
                    } else if (connected != null) {
                        sandbox = connected
                        val instance = runCatching { connected.createIsolate() }.getOrNull()
                        isolate = instance
                        if (instance == null) fallback(bundle, ready)
                        else {
                            val load = runCatching { instance.evaluateJavaScriptAsync("$bundle\n; 'ready'") }.getOrNull()
                            if (load == null) fallback(bundle, ready)
                            else watch(load) { value ->
                                if (!closed) {
                                    if (value == "ready") ready(true) else fallback(bundle, ready)
                                }
                            }
                        }
                    } else fallback(bundle, ready)
                }
                return
            }
        } catch (_: RuntimeException) {
            // A device can report support and still fail to connect to its WebView provider.
        }
        fallback(bundle, ready)
    }

    private fun fallback(bundle: String, ready: (Boolean) -> Unit) {
        releaseSandbox()
        try {
            val view = WebView(context)
            webView = view
            view.settings.apply {
                javaScriptEnabled = true
                blockNetworkLoads = true
                allowFileAccess = false
                allowContentAccess = false
                domStorageEnabled = false
                cacheMode = WebSettings.LOAD_NO_CACHE
            }
            view.webViewClient = object : WebViewClient() {
                private var loaded = false
                override fun onPageFinished(view: WebView, url: String) {
                    if (closed || loaded) return
                    loaded = true
                    view.evaluateJavascript("$bundle\n; 'ready'") { value ->
                        if (!closed) ready(value == "\"ready\"")
                    }
                }

                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    if (webView === view) {
                        webView = null
                        view.destroy()
                        if (!closed) ready(false)
                    }
                    return true
                }
            }
            view.loadDataWithBaseURL(null, "<!doctype html><title>CallGuard</title>", "text/html", "UTF-8", null)
        } catch (_: RuntimeException) {
            if (!closed) ready(false)
        }
    }

    fun score(candidates: List<SpeechInput>, language: CallLanguage, callback: (TimedRisk?) -> Unit) {
        val texts = candidates.joinToString(",", "[", "]") { jsString(it.text) }
        val script = "JSON.stringify($texts.map(text => CallGuardDetect.score(text, ${jsString(language.tag)})))"
        val times = candidates.map { it.chunkAt to it.partialAt }
        try {
            val engine = isolate
            if (engine != null) {
                watch(engine.evaluateJavaScriptAsync(script)) { result ->
                    if (!closed) callback(parseRisks(result, times))
                }
            } else {
                val view = webView
                if (view == null) callback(null)
                else view.evaluateJavascript(script) { result ->
                    if (!closed) {
                        val json = runCatching { JSONTokener(result).nextValue() as? String }.getOrNull()
                        callback(parseRisks(json, times))
                    }
                }
            }
        } catch (_: RuntimeException) {
            if (!closed) callback(null)
        }
    }

    private fun <T> watch(future: ListenableFuture<T>, callback: (T?) -> Unit) {
        future.addListener({ callback(runCatching { future.get() }.getOrNull()) }, main)
    }

    private fun releaseSandbox() {
        runCatching { isolate?.close() }
        isolate = null
        runCatching { sandbox?.close() }
        sandbox = null
    }

    override fun close() {
        if (closed) return
        closed = true
        releaseSandbox()
        runCatching { webView?.destroy() }
        webView = null
    }
}

private fun jsString(text: String): String = JSONObject.quote(text)
    .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")

private fun parseRisks(json: String?, times: List<Pair<Long, Long?>>): TimedRisk? = runCatching {
    val results = JSONArray(json ?: return null)
    if (results.length() != times.size) return null
    mergeRisks(times.mapIndexed { index, (chunkAt, partialAt) ->
        val risk = parseRisk(results.getJSONObject(index))
        TimedRisk(risk, chunkAt, partialAt.takeIf { risk.rules.isNotEmpty() })
    })
}.getOrNull()

private fun parseRisk(value: JSONObject): Risk {
    val level = when (value.getString("level")) {
        "safe" -> RiskLevel.SAFE
        "careful" -> RiskLevel.CAREFUL
        "scam-likely" -> RiskLevel.SCAM_LIKELY
        else -> error("Unknown risk level")
    }
    val rules = value.getJSONArray("rules")
    return Risk(value.getInt("score"), level, List(rules.length()) { index ->
        val reason = rules.getJSONObject(index)
        Reason(reason.getString("id"), reason.getString("explanation"))
    })
}
