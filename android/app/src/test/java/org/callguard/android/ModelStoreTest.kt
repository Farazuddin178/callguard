package org.callguard.android

import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.security.MessageDigest
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class ModelStoreTest {
    @get:Rule val temporary = TemporaryFolder()

    @Test fun downloadsVerifiesExtractsAndCanBeDeleted() {
        val root = temporary.newFolder()
        val bytes = archive()
        val expected = spec(bytes)
        var downloads = 0
        val store = ModelStore(root) { url, useStream ->
            assertEquals("https://alphacephei.com/vosk/models/fixture.zip", url)
            downloads++
            bytes.inputStream().use(useStream)
        }
        val progress = mutableListOf<Int>()
        store.install(expected) { progress.add(it) }
        store.install(expected)
        assertEquals(1, downloads)
        assertEquals(100, progress.last())
        assertEquals(expected.sha256, root.resolve("fixture/.verified").readText())
        assertEquals("am/final.mdl", root.resolve("fixture/am/final.mdl").readText())
        assertTrue(store.deleteAll())
        assertFalse(root.exists())
    }

    @Test fun checksumMismatchLeavesNoFilesAndAllowsRetry() {
        val root = temporary.newFolder()
        val bytes = archive()
        var next = bytes.copyOf().apply { this[0] = 0 }
        val store = ModelStore(root) { _, consume -> next.inputStream().use(consume) }
        val expected = spec(bytes)
        assertThrows(IOException::class.java) { store.install(expected) }
        assertTrue(root.list().orEmpty().isEmpty())
        next = bytes
        store.install(expected)
        assertTrue(root.resolve("fixture/.verified").isFile)
    }

    @Test fun rejectsTruncatedDownloadsAndArchiveTraversal() {
        val root = temporary.newFolder()
        var bytes = archive()
        val complete = spec(bytes)
        bytes = bytes.copyOf(bytes.size - 1)
        val store = ModelStore(root) { _, consume -> bytes.inputStream().use(consume) }
        assertThrows(IOException::class.java) { store.install(complete) }
        bytes = archive("fixture/../escape")
        assertThrows(IOException::class.java) { store.install(spec(bytes)) }
        assertTrue(root.list().orEmpty().isEmpty())
    }

    private fun spec(bytes: ByteArray) = ModelArchive(
        "fixture", bytes.size.toLong(), MessageDigest.getInstance("SHA-256")
            .digest(bytes).joinToString("") { "%02x".format(it) },
    )

    private fun archive(extra: String? = null): ByteArray {
        val buffer = ByteArrayOutputStream()
        ZipOutputStream(buffer).use { zip ->
            for (entry in listOfNotNull("fixture/am/final.mdl", "fixture/conf/model.conf", extra)) {
                zip.putNextEntry(ZipEntry(entry))
                zip.write(entry.substringAfter('/').toByteArray())
                zip.closeEntry()
            }
        }
        return buffer.toByteArray()
    }
}
