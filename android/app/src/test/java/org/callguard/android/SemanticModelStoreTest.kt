package org.callguard.android

import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.IOException
import java.security.MessageDigest

class SemanticModelStoreTest {
    @get:Rule val temp = TemporaryFolder()

    private val paths = listOf("config.json", "tokenizer.json", "tokenizer_config.json", "heads.json",
        "onnx/model_quantized.onnx")
    private val contents = "model fixture".toByteArray()
    private val checksum = MessageDigest.getInstance("SHA-256").digest(contents).toHex()
    private val descriptors = paths.map { SemanticModelFile(it, contents.size.toLong(), checksum) }
    private val bundle = SemanticBundle("manifest fixture", descriptors, descriptors.sumOf { it.bytes })

    @Test fun checksEveryFileAndPublishesOnlyTheCompleteBundle() {
        val base = "https://example.invalid/scam-model/"
        val requests = mutableListOf<String>()
        var corrupt = true
        val model = SemanticModelStore(temp.root, base) { url, copy ->
            requests.add(url)
            val bytes = if (corrupt && url.endsWith(".onnx")) contents.reversedArray() else contents
            copy(bytes.inputStream())
        }

        assertThrows(IOException::class.java) { model.install(bundle) }
        assertNull(model.installed(bundle))
        assertTrue(temp.root.listFiles().orEmpty().isEmpty())

        requests.clear()
        corrupt = false
        model.install(bundle)
        assertEquals(paths.map { base + it }, requests)
        val folder = requireNotNull(model.installed(bundle))
        assertArrayEquals(contents, folder.resolve(paths.last()).readBytes())
        assertEquals(bundle.manifest, folder.resolve("manifest.json").readText())
        assertNull(model.installed(bundle.copy(manifest = "different candidate pin")))

        model.install(bundle)
        assertEquals(paths.size, requests.size)
        assertTrue(model.deleteAll())
        assertNull(model.installed(bundle))
    }

    @Test fun rejectsUnsafePathsDuplicateFilesAndInvalidSize() {
        assertThrows(IllegalArgumentException::class.java) { SemanticModelFile("../off-device.json", 10, checksum) }
        assertThrows(IllegalArgumentException::class.java) { SemanticBundle(bundle.manifest,
            descriptors + descriptors.first(), bundle.totalBytes + descriptors.first().bytes) }
        assertThrows(IllegalArgumentException::class.java) { bundle.copy(totalBytes = bundle.totalBytes + 1) }
    }
}
