package org.callguard.android

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebMessage
import android.webkit.WebMessagePort
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import java.io.ByteArrayInputStream
import java.io.File

private const val ORIGIN = "https://callguard.localhost"
private const val ENTRY = "/semantic-runtime/index.html"
private const val MODEL_PREFIX = "/scam-model/"
private val runtimeAssetPath = Regex("/semantic-runtime/assets/[a-zA-Z0-9_.-]+\\.(?:js|mjs|wasm)")

internal class SemanticWebView(
    private val context: Context,
    bundle: SemanticBundle,
    private val installed: File,
    private val modelReady: () -> Unit,
) : AutoCloseable {
    private val handler = Handler(Looper.getMainLooper())
    private val modelPaths = bundle.files.map { it.path }.toSet() + "manifest.json"
    private var webView: WebView? = null
    private var channel: WebMessagePort? = null
    private var pending: ((String?) -> Unit)? = null
    private var inferenceStartedAt = 0L
    private val timeout = Runnable { disable() }
    var ready = false
        private set
    var failed = false
        private set

    fun open() {
        try {
            val page = WebView(context)
            webView = page
            page.settings.apply {
                javaScriptEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                domStorageEnabled = false
                cacheMode = WebSettings.LOAD_NO_CACHE
                // blockNetworkLoads would reject synthetic HTTPS before interception. Every
                // request below receives local bytes or an explicit denial, with a localhost origin.
                safeBrowsingEnabled = false
            }
            page.webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(message: ConsoleMessage): Boolean = true
            }
            page.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
                    localResponse(request)

                override fun onPageFinished(view: WebView, url: String) {
                    if (view !== webView || url != ORIGIN + ENTRY || channel != null) return
                    runCatching {
                        val (local, remote) = view.createWebMessageChannel()
                        channel = local
                        local.setWebMessageCallback(object : WebMessagePort.WebMessageCallback() {
                            override fun onMessage(port: WebMessagePort, message: WebMessage) {
                                if (port === channel) receive(message.data)
                            }
                        }, handler)
                        view.postWebMessage(WebMessage("connect", arrayOf(remote)), Uri.parse(ORIGIN))
                    }.onFailure { disable() }
                }

                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    if (view === webView) disable()
                    return true
                }
            }
            handler.postDelayed(timeout, 20_000)
            page.loadUrl(ORIGIN + ENTRY)
        } catch (_: RuntimeException) {
            disable()
        }
    }

    fun predict(segments: List<String>, callback: (String?) -> Unit) {
        val port = channel
        if (!ready || port == null || pending != null) {
            callback(null)
            return
        }
        pending = callback
        inferenceStartedAt = SystemClock.elapsedRealtime()
        handler.postDelayed(timeout, 2_000)
        runCatching { port.postMessage(WebMessage(JSONArray(segments).toString())) }.onFailure { disable() }
    }

    private fun receive(data: String?) {
        if (!ready && data == "ready") {
            ready = true
            handler.removeCallbacks(timeout)
            modelReady()
            return
        }
        if (!ready || data == null || !data.startsWith('{') || data.length > 16_384) {
            disable()
            return
        }
        val callback = pending ?: return
        pending = null
        handler.removeCallbacks(timeout)
        GuardDiagnostics.semanticInference(SystemClock.elapsedRealtime() - inferenceStartedAt)
        callback(data)
    }

    private fun disable() {
        val callback = pending
        failed = true
        close()
        callback?.invoke(null)
    }

    private fun localResponse(request: WebResourceRequest): WebResourceResponse {
        val uri = request.url
        val path = uri.path ?: return denied()
        if (request.method != "GET" || uri.scheme != "https" || uri.encodedAuthority != "callguard.localhost" ||
            uri.encodedPath != path || uri.query != null || (request.isForMainFrame && path != ENTRY)) return denied()

        val input = runCatching {
            when {
                path == ENTRY || runtimeAssetPath.matches(path) -> context.assets.open(path.removePrefix("/"))
                path.startsWith(MODEL_PREFIX) && path.removePrefix(MODEL_PREFIX) in modelPaths ->
                    installed.resolve(path.removePrefix(MODEL_PREFIX)).inputStream()
                else -> null
            }
        }.getOrNull() ?: return denied()
        val mime = when (path.substringAfterLast('.')) {
            "html" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "json" -> "application/json"
            "wasm" -> "application/wasm"
            else -> "application/octet-stream"
        }
        val headers = mapOf("Cache-Control" to "no-store", "X-Content-Type-Options" to "nosniff")
        return WebResourceResponse(mime, null, 200, "OK", headers, input)
    }

    override fun close() {
        handler.removeCallbacks(timeout)
        ready = false
        pending = null
        runCatching { channel?.close() }
        channel = null
        val page = webView
        webView = null
        runCatching { page?.destroy() }
    }

    private fun denied() = WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", emptyMap(),
        ByteArrayInputStream(byteArrayOf()))
}
