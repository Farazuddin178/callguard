package org.callguard.android

import android.content.Context
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.URI
import java.security.MessageDigest
import org.json.JSONObject

private val modelHash = Regex("[0-9a-f]{64}")
private val requiredModelFiles = setOf(
    "config.json", "tokenizer.json", "tokenizer_config.json", "heads.json", "onnx/model_quantized.onnx",
)

internal data class SemanticModelFile(val path: String, val bytes: Long, val sha256: String) {
    init {
        require(path in requiredModelFiles)
        require(bytes in 1..40_000_000 && modelHash.matches(sha256))
    }
}

internal data class SemanticBundle(
    val manifest: String,
    val files: List<SemanticModelFile>,
    val totalBytes: Long,
) {
    init {
        val paths = files.map { it.path }.toSet()
        require(files.size == requiredModelFiles.size && paths == requiredModelFiles)
        require(totalBytes == files.sumOf { it.bytes } && totalBytes <= 40_000_000)
    }

    val verifiedHash: String = MessageDigest.getInstance("SHA-256")
        .digest(manifest.toByteArray(Charsets.UTF_8)).toHex()

    companion object {
        fun fromApk(context: Context): SemanticBundle? = runCatching {
            val text = context.assets.open("semantic-runtime/manifest.json").bufferedReader().use { it.readText() }
            val value = JSONObject(text)
            require(value.getInt("schemaVersion") == 1 && modelHash.matches(value.getString("configHash")))
            val files = value.getJSONArray("files")
            require(files.length() == requiredModelFiles.size)
            SemanticBundle(text, List(files.length()) { index ->
                val file = files.getJSONObject(index)
                SemanticModelFile(file.getString("path"), file.getLong("bytes"), file.getString("sha256"))
            }, value.getLong("totalBytes"))
        }.getOrNull()
    }
}

internal class SemanticModelStore(
    private val root: File,
    private val base: String,
    private val download: (String, (InputStream) -> Unit) -> Unit = ::downloadModel,
) {
    fun installed(bundle: SemanticBundle): File? = root.resolve(bundle.verifiedHash).takeIf { location ->
        runCatching {
            location.resolve("manifest.json").readText() == bundle.manifest &&
                bundle.files.all { location.resolve(it.path).let { file -> file.isFile && file.length() == it.bytes } }
        }.getOrDefault(false)
    }

    @Synchronized
    fun install(bundle: SemanticBundle, progress: (Int) -> Unit = {}) {
        if (installed(bundle) != null) return
        val uri = URI(base)
        require(uri.scheme == "https" && uri.host != null && uri.userInfo == null &&
            uri.query == null && uri.fragment == null && uri.path.endsWith('/'))
        if (!root.isDirectory && !root.mkdirs()) throw IOException("Cannot create model directory")
        val staging = root.resolve(".install")
        if (!staging.deleteRecursively() || !staging.mkdir()) throw IOException("Cannot prepare model directory")
        try {
            var completed = 0L
            for (asset in bundle.files) {
                val file = staging.resolve(asset.path)
                file.parentFile?.mkdirs()
                download(uri.resolve(asset.path).toString()) { input ->
                    copyVerifiedModel(input, file, asset.bytes, asset.sha256) { bytes ->
                        progress(((completed + bytes) * 100 / bundle.totalBytes).toInt())
                    }
                }
                completed += asset.bytes
            }
            staging.resolve("manifest.json").writeText(bundle.manifest)
            val destination = root.resolve(bundle.verifiedHash)
            if (!destination.deleteRecursively() || !staging.renameTo(destination)) {
                throw IOException("Cannot install semantic model")
            }
            root.listFiles().orEmpty().filter { it != destination }.forEach { it.deleteRecursively() }
        } finally {
            staging.deleteRecursively()
        }
    }

    @Synchronized
    fun deleteAll(): Boolean = root.deleteRecursively()
}
