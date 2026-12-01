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
    private var semantic: SemanticWebView? = null
    private var closed = false
    private var windowEpoch: Int? = null
    private var lastFinalAt = Long.MIN_VALUE
    private var modelActive = false

    val scoreIntervalMs: Long get() = if (semantic?.ready == true) 500 else 250

    fun openSemantic(modelReady: () -> Unit) {
        val bundle = SemanticBundle.fromApk(context) ?: return
        val installed = NativeSettings.semanticModels(context).installed(bundle) ?: return
        semantic = SemanticWebView(context, bundle, installed, modelReady).also { it.open() }
    }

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

    fun hasUnscoredFinal(speech: SpeechSnapshot, epoch: Int, earliestAt: Long?): Boolean =
        semantic?.ready == true && speech.nextFinal(
            if (windowEpoch == epoch) lastFinalAt else Long.MIN_VALUE, earliestAt,
        ) != null

    fun score(candidates: List<SpeechInput>, language: CallLanguage, speech: SpeechSnapshot,
        epoch: Int, earliestAt: Long?, callback: (TimedRisk?) -> Unit) {
        if (windowEpoch != epoch) {
            windowEpoch = epoch
            lastFinalAt = Long.MIN_VALUE
            modelActive = false
        }
        val encoder = semantic
        val final = speech.nextFinal(lastFinalAt, earliestAt)
        val window = final ?: speech.latestWindow?.takeIf { earliestAt == null || it.chunkAt >= earliestAt }
        val alternate = speech.alternateWindow?.takeIf { earliestAt == null || it.chunkAt >= earliestAt }
        val primary = window ?: alternate ?: candidates.last()
        val previews = listOfNotNull(speech.latestWindow, alternate).filter {
            it.text != primary.text && (earliestAt == null || it.chunkAt >= earliestAt)
        }.distinctBy { it.text }
        if (encoder?.ready != true || (final == null && !modelActive)) {
            modelActive = false
            scoreFallback(candidates, language, callback)
            return
        }
        val context = speech.previousFinals(primary.chunkAt, earliestAt).map { it.text }
        val previous = context.lastOrNull().orEmpty()
        if (final != null) lastFinalAt = final.chunkAt
        scoreWindows(primary, previews, language, "null", final != null, epoch, previous) { first ->
            if (final == null || (modelActive && first?.risk?.level == RiskLevel.SCAM_LIKELY)) {
                callback(first)
            } else encoder.predict(context + final.text) { prediction ->
                if (closed) return@predict
                modelActive = prediction != null
                if (prediction == null) scoreFallback(candidates, language, callback)
                else scoreWindows(primary, emptyList(), language, jsString(prediction), true, epoch, previous) { scored ->
                    callback(mergeRisks(listOfNotNull(first, scored)))
                }
            }
        }
    }

    private fun scoreFallback(candidates: List<SpeechInput>, language: CallLanguage, callback: (TimedRisk?) -> Unit) {
        val tag = jsString(language.tag)
        val scores = candidates.joinToString(",") { "CallGuardDetect.scoreCallFallback(${jsString(it.text)}, $tag)" }
        evaluateScores(scores, candidates, callback)
    }

    private fun scoreWindows(primary: SpeechInput, previews: List<SpeechInput>, language: CallLanguage,
        prediction: String, final: Boolean, epoch: Int, previous: String, callback: (TimedRisk?) -> Unit) {
        val tag = jsString(language.tag)
        val candidates = listOf(primary) + previews
        val scores = candidates.mapIndexed { index, candidate ->
            val argument = if (index == 0) prediction else "null"
            "CallGuardDetect.scoreCall(${jsString(candidate.text)}, $tag, $argument, ${candidate.chunkAt}, ${index == 0 && final}, $epoch, ${jsString(previous)})"
        }.joinToString(",")
        evaluateScores(scores, candidates, callback)
    }

    private fun evaluateScores(scores: String, candidates: List<SpeechInput>, callback: (TimedRisk?) -> Unit) {
        val script = "JSON.stringify([$scores])"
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
        semantic?.close()
        semantic = null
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
        TimedRisk(risk, chunkAt, partialAt.takeIf { risk.reasons.isNotEmpty() })
    })
}.getOrNull()

private fun parseRisk(value: JSONObject): Risk {
    val level = when (value.getString("level")) {
        "safe" -> RiskLevel.SAFE
        "careful" -> RiskLevel.CAREFUL
        "scam-likely" -> RiskLevel.SCAM_LIKELY
        else -> error("Unknown risk level")
    }
    fun reasons(entries: JSONArray?) = List(entries?.length() ?: 0) { index ->
        val reason = requireNotNull(entries).getJSONObject(index)
        Reason(reason.getString("id"), reason.getString("explanation"))
    }
    val windows = value.optJSONArray("callEvidence")
    val evidence = List(windows?.length() ?: 0) { index ->
        val item = requireNotNull(windows).getJSONObject(index)
        CallWindowReason(item.getInt("window"), item.getString("explanation"))
    }
    return Risk(value.getInt("score"), level, reasons(value.getJSONArray("rules")),
        reasons(value.optJSONArray("modelCategories")), value.optBoolean("modelEscalated"), evidence)
}
