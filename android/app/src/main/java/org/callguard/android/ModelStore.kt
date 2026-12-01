package org.callguard.android

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URI
import java.security.MessageDigest
import java.util.zip.ZipInputStream

internal enum class CallLanguage(
    val tag: String,
    val model: String,
    val sizeMb: Int,
    val bytes: Long,
    val sha256: String,
    val sample: String,
) {
    EN("en", "vosk-model-small-en-in-0.4", 36, 37_573_330,
        "20663dcac4d5cb783a579c54d98339344a688e4ec6e1b4a4b059fd1235454cc7", "practice-en.mp3"),
    HI("hi", "vosk-model-small-hi-0.22", 42, 44_458_845,
        "7c50a10866889f0ac21d912c20537a055a597ed09fc1d3e5bcd798f9f0017e48", "hi-parcel.mp3"),
}

internal data class ModelArchive(val name: String, val bytes: Long, val sha256: String) {
    val url: String get() = "https://alphacephei.com/vosk/models/$name.zip"
}

internal class ModelStore(
    private val root: File,
    private val download: (String, (InputStream) -> Unit) -> Unit = ::downloadModel,
) {
    fun installed(language: CallLanguage): File? = installed(language.archive())

    private fun installed(model: ModelArchive): File? = root.resolve(model.name).takeIf {
        runCatching { it.resolve(".verified").takeIf(File::isFile)?.readText() }.getOrNull() == model.sha256 &&
            it.resolve("am/final.mdl").isFile && it.resolve("conf/model.conf").isFile
    }

    fun install(language: CallLanguage, progress: (Int) -> Unit = {}) = install(language.archive(), progress)

    @Synchronized
    fun install(model: ModelArchive, progress: (Int) -> Unit = {}) {
        if (installed(model) != null) return
        if (!root.isDirectory && !root.mkdirs()) throw IOException("Cannot create model directory")
        val staging = root.resolve(".install")
        if (!staging.deleteRecursively() || !staging.mkdir()) throw IOException("Cannot prepare model directory")
        try {
            val archive = staging.resolve("model.zip")
            val buffer = ByteArray(32 * 1024)
            download(model.url) { input ->
                copyVerifiedModel(input, archive, model.bytes, model.sha256) { bytes ->
                    progress((bytes * 100 / model.bytes).toInt())
                }
            }
            val extracted = staging.resolve("extracted")
            unzip(archive, extracted, model.name, buffer)
            val folder = extracted.resolve(model.name)
            if (!folder.resolve("am/final.mdl").isFile || !folder.resolve("conf/model.conf").isFile) {
                throw IOException("Incomplete model")
            }
            folder.resolve(".verified").writeText(model.sha256)
            val destination = root.resolve(model.name)
            if (!destination.deleteRecursively() || !folder.renameTo(destination)) {
                throw IOException("Cannot install model")
            }
        } finally {
            staging.deleteRecursively()
        }
    }

    @Synchronized
    fun deleteAll(): Boolean = root.deleteRecursively()

    private fun unzip(archive: File, extracted: File, name: String, buffer: ByteArray) {
        val modelRoot = extracted.resolve(name).canonicalFile
        var total = 0L
        var entries = 0
        ZipInputStream(archive.inputStream().buffered()).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                val file = extracted.resolve(entry.name).canonicalFile
                if (++entries > 1_000 || file != modelRoot && !file.toPath().startsWith(modelRoot.toPath())) {
                    throw IOException("Unexpected model archive entry")
                }
                if (entry.isDirectory) {
                    if (!file.isDirectory && !file.mkdirs()) throw IOException("Cannot create model subdirectory")
                } else {
                    val parent = file.parentFile ?: throw IOException("Missing model directory")
                    if (!parent.isDirectory && !parent.mkdirs()) throw IOException("Cannot create model subdirectory")
                    file.outputStream().use { output ->
                        while (true) {
                            val count = zip.read(buffer)
                            if (count < 0) break
                            total += count
                            if (total > 256L * 1024 * 1024) throw IOException("Model archive is too large")
                            output.write(buffer, 0, count)
                        }
                    }
                }
                zip.closeEntry()
            }
        }
    }
}

private fun CallLanguage.archive() = ModelArchive(model, bytes, sha256)

internal fun copyVerifiedModel(
    input: InputStream, file: File, expectedBytes: Long, sha256: String, progress: (Long) -> Unit = {},
) {
    val checksum = MessageDigest.getInstance("SHA-256")
    val buffer = ByteArray(32 * 1024)
    var bytes = 0L
    file.outputStream().use { output ->
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            bytes += count
            if (bytes > expectedBytes) throw IOException("Incorrect model download size")
            checksum.update(buffer, 0, count)
            output.write(buffer, 0, count)
            progress(bytes)
        }
    }
    if (bytes != expectedBytes || checksum.digest().toHex() != sha256) throw IOException("Model verification failed")
}

internal fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }

internal fun downloadModel(url: String, consume: (InputStream) -> Unit) {
    val connection = URI(url).toURL().openConnection() as HttpURLConnection
    try {
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 20_000
        connection.readTimeout = 30_000
        if (connection.responseCode != HttpURLConnection.HTTP_OK) throw IOException("Model download failed")
        connection.inputStream.use(consume)
    } finally {
        connection.disconnect()
    }
}
