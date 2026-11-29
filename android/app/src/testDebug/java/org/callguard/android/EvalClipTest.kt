package org.callguard.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class EvalClipTest {
    @get:Rule
    val temporaryFolder = TemporaryFolder()

    @Test
    fun acceptsSafeIdsAndSupportedLanguagesWithDefaults() {
        for (tag in listOf("hi", "en", "te")) {
            val request = requireNotNull(EvalClipRequest.parse("clip-01.webm", tag))
            assertEquals("clip-01.webm", request.fileId)
            assertEquals(tag, request.language.tag)
            assertEquals(180, request.maxSeconds)
            assertFalse(request.continueAfterRed)
        }
        assertNotNull(EvalClipRequest.parse("c".repeat(128), "hi", 1))
        assertTrue(requireNotNull(EvalClipRequest.parse("hi_2.m4a", "hi", 3600, true)).continueAfterRed)
    }

    @Test
    fun rejectsTraversalUnsafeTokensAndMalformedExtras() {
        for (file in listOf(null, 42, "", ".", "..", "../a.mp3", "dir/a.mp3", "dir\\a.mp3",
            "a..mp3", "C:a.mp3", "a b.mp3", "a\nb.mp3", "a=1.mp3", "c".repeat(129))) {
            assertNull(EvalClipRequest.parse(file, "hi"))
        }
        for (lang in listOf(null, "", "HI", "hi-IN", "fr", 1)) {
            assertNull(EvalClipRequest.parse("clip.ogg", lang))
        }
        for (seconds in listOf(null, -1, 0, 3601, Int.MAX_VALUE, 180L, "180")) {
            assertNull(EvalClipRequest.parse("clip.wav", "en", seconds))
        }
        assertNull(EvalClipRequest.parse("clip.wav", "en", 5, "true"))
    }

    @Test
    fun resolvesOnlyReadableFilesInsideThePrivateEvalFolder() {
        val filesDir = temporaryFolder.newFolder("files")
        val request = requireNotNull(EvalClipRequest.parse("clip.wav", "en"))
        File(filesDir, "clip.wav").writeText("outside eval")
        assertNull(request.resolveFile(filesDir))

        val clip = File(temporaryFolder.newFolder("files", "eval"), "clip.wav")
        assertTrue(clip.mkdir())
        assertNull(request.resolveFile(filesDir))
        assertTrue(clip.delete())
        clip.writeText("fixture")
        assertEquals(clip.canonicalFile, request.resolveFile(filesDir))
    }

    @Test
    fun resultHasStableFieldsAndOnlyMetricsAndIds() {
        val metrics = EvalClipMetrics("hi_001.mp3", CallLanguage.HI)
        metrics.scored(1_000, Risk(99, RiskLevel.SCAM_LIKELY, listOf(Reason("before", "ignored"))))
        metrics.playbackStarted(2_000, 12_000)
        val reason = Reason("official-impersonation", "free text\nfile=other.mp3")
        metrics.scored(3_005, Risk(52, RiskLevel.CAREFUL, listOf(reason)))
        metrics.scored(3_400, Risk(65, RiskLevel.CAREFUL, listOf(reason)))
        metrics.scored(4_250, Risk(90, RiskLevel.SCAM_LIKELY, listOf(
            Reason("sensitive-information-request", "ignore this"), Reason("unsafe\ntext", "ignore this"),
        )))
        metrics.scored(4_700, Risk(93, RiskLevel.SCAM_LIKELY, listOf(reason)))
        metrics.counts(SpeechCounts(5, 1, 2))
        metrics.counts(SpeechCounts(2, 1, 1))
        assertEquals(
            "eval_result file=hi_001.mp3 lang=hi engine=ANDROID_ON_DEVICE clip_ms=12000 played_ms=2800 " +
                "first_careful_ms=1005 first_red_ms=2250 max_risk=93 level=SCAM_LIKELY " +
                "rule_ids=official-impersonation,sensitive-information-request partials=7 segments=2 " +
                "clipped_chunks=3 outcome=RED",
            metrics.resultLine(RecognitionEngine.ANDROID_ON_DEVICE, 2_800, failed = false),
        )
    }

    @Test
    fun missingThresholdsAndFailedStartsHaveStableSentinels() {
        val invalid = EvalClipMetrics("..\\clip\nextra", null)
        assertEquals(
            "eval_result file=INVALID lang=NONE engine=NONE clip_ms=0 played_ms=0 " +
                "first_careful_ms=-1 first_red_ms=-1 max_risk=0 level=SAFE rule_ids= " +
                "partials=0 segments=0 clipped_chunks=0 outcome=ERROR",
            invalid.resultLine(null, 0, failed = true),
        )
        val metrics = EvalClipMetrics("clip.m4a", CallLanguage.EN)
        metrics.playbackStarted(100, 600)
        assertTrue(metrics.resultLine(RecognitionEngine.VOSK_SINGLE, 600, false).endsWith("outcome=SAFE"))
        metrics.scored(200, Risk(40, RiskLevel.CAREFUL, emptyList()))
        assertTrue(metrics.resultLine(RecognitionEngine.VOSK_SINGLE, 600, false).endsWith("outcome=CAREFUL"))
        assertTrue(metrics.resultLine(RecognitionEngine.VOSK_SINGLE, 600, true).endsWith("outcome=ERROR"))

        val directRed = EvalClipMetrics("clip.webm", CallLanguage.TE)
        directRed.playbackStarted(100, 600)
        directRed.scored(200, Risk(80, RiskLevel.SCAM_LIKELY, emptyList()))
        directRed.scored(300, Risk(40, RiskLevel.CAREFUL, emptyList()))
        assertTrue(directRed.resultLine(null, 500, false).contains("first_careful_ms=-1 first_red_ms=100"))
    }
}
