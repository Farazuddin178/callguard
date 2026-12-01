package org.callguard.android

import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class RecognitionPolicyTest {
    @Test fun recentAudioWithoutNewTextUsesBoundedRetries() {
        val restarts = RecognitionRestarts()
        val delays = (0..3).map {
            val progress = RecognitionProgress()
            progress.heard("same partial", false)
            assertFalse(progress.stalled(100, 100, 100))
            progress.heard("same partial", false)
            assertFalse(progress.stalled(10_099, 10_099, 100))
            assertTrue(progress.stalled(10_100, 10_100, 100))
            restarts.nextDelay(retryable = true)
        }
        assertEquals(listOf(250L, 500L, 1_000L, null), delays)
    }

    @Test fun silenceAndNewHypothesesResetTheStallTimer() {
        val progress = RecognitionProgress()
        assertFalse(progress.stalled(500, 100, 200))
        assertFalse(progress.stalled(1_000, 1_000, 200))
        assertFalse(progress.stalled(11_000, 1_000, 200))
        assertFalse(progress.stalled(11_100, 11_100, 200))
        progress.heard("new words", false)
        assertFalse(progress.stalled(21_100, 21_100, 200))
        progress.heard("new words", true)
        assertFalse(progress.stalled(31_100, 31_100, 200))
    }
    @Test fun fallbackDiagnosticsPreserveNumericPlatformCodesAndSeparateRetryExhaustion() {
        val retryable = setOf(3, 4, 6, 7, 8, 10, 11)
        for (code in 1..15) {
            assertEquals(PlatformSpeechError(code, code in retryable), platformSpeechError(code))
        }
        assertEquals(PlatformSpeechError(42, false), platformSpeechError(42))
        assertEquals(PlatformFallback.PROVIDER_ERROR, exhaustedFallback(PlatformFallback.PROVIDER_ERROR, false))
        assertEquals(PlatformFallback.RETRIES_EXHAUSTED, exhaustedFallback(PlatformFallback.PROVIDER_ERROR, true))
    }

    @Test fun installedPlatformModelPrecedesDualAndSingleVosk() {
        assertEquals(listOf(RecognitionEngine.ANDROID_ON_DEVICE, RecognitionEngine.VOSK_DUAL, RecognitionEngine.VOSK_SINGLE),
            engineOrder(36, OfflineModel.INSTALLED, 2))
        assertEquals(listOf(RecognitionEngine.ANDROID_ON_DEVICE), engineOrder(33, OfflineModel.INSTALLED, 0))
        assertEquals(listOf(RecognitionEngine.VOSK_SINGLE), engineOrder(32, OfflineModel.INSTALLED, 1))
    }

    @Test fun pendingOrUnavailablePlatformModelNeverStartsAPlatformSession() {
        for (status in OfflineModel.entries.filter { it != OfflineModel.INSTALLED }) {
            assertEquals(listOf(RecognitionEngine.VOSK_DUAL, RecognitionEngine.VOSK_SINGLE),
                engineOrder(36, status, 2))
            assertEquals(emptyList<RecognitionEngine>(), engineOrder(36, status, 0))
        }
    }

    @Test fun checkedLanguageDistinguishesInstalledPendingAndDownloadableModels() {
        assertEquals(OfflineModel.INSTALLED,
            modelStatus(CallLanguage.HI, listOf("HI_in"), listOf("hi-IN"), listOf("hi-IN")))
        assertEquals(OfflineModel.PENDING, modelStatus(CallLanguage.HI, emptyList(), listOf("hi"), emptyList()))
        assertEquals(OfflineModel.DOWNLOADABLE, modelStatus(CallLanguage.EN, listOf("en-US"), emptyList(), listOf("en-IN")))
        assertEquals(OfflineModel.UNAVAILABLE, modelStatus(CallLanguage.EN, listOf("en-US"), emptyList(), emptyList()))
    }

    @Test fun retriesHaveBoundedBackoffAndStopOrFatalErrorPreventsRestart() {
        val retry = RecognitionRestarts()
        assertEquals(250L, retry.nextDelay(retryable = true))
        assertEquals(500L, retry.nextDelay(retryable = true))
        assertEquals(1_000L, retry.nextDelay(retryable = true))
        assertNull(retry.nextDelay(retryable = true))
        assertNull(retry.nextDelay(retryable = true, healthyEnd = true))

        val healthy = RecognitionRestarts()
        assertEquals(250L, healthy.nextDelay(retryable = true))
        healthy.recognizedFinal()
        assertEquals(250L, healthy.nextDelay(retryable = true))
        assertEquals(200L, healthy.nextDelay(retryable = true, healthyEnd = true))
        assertNull(healthy.nextDelay(retryable = false))
        assertNull(healthy.nextDelay(retryable = true))

        val stopped = RecognitionRestarts()
        stopped.close()
        assertNull(stopped.nextDelay(retryable = true, healthyEnd = true))
    }

    @Test fun pipeWritesLittleEndianDropsBackpressureAndZerosScratch() {
        var attempts = 0
        var closes = 0
        var scratch: ByteArray? = null
        val writer = PcmPipeWriter(sink = { bytes, size ->
            attempts++
            scratch = bytes
            assertArrayEquals(byteArrayOf(0x34, 0x12, -2, -1), bytes.copyOf(size))
            attempts != 1
        }, closeSink = { closes++ })
        assertFalse(writer.offer(shortArrayOf(0x1234, -2), 2))
        assertTrue(scratch!!.all { it == 0.toByte() })
        assertTrue(writer.offer(shortArrayOf(0x1234, -2), 2))
        writer.close()
        writer.close()
        assertFalse(writer.offer(shortArrayOf(1), 1))
        assertEquals(2, attempts)
        assertEquals(1, closes)
        assertTrue(scratch!!.all { it == 0.toByte() })
    }

    @Test fun pipeOfferDoesNotWaitForAnotherWriterOrQueueAudio() {
        val entered = CountDownLatch(1)
        val release = CountDownLatch(1)
        val pool = Executors.newFixedThreadPool(2)
        val writer = PcmPipeWriter(sink = { _, _ ->
            entered.countDown()
            release.await(3, TimeUnit.SECONDS)
        }, closeSink = {})
        try {
            val writing = pool.submit<Boolean> { writer.offer(shortArrayOf(10), 1) }
            assertTrue(entered.await(2, TimeUnit.SECONDS))
            val competing = pool.submit<Boolean> { writer.offer(shortArrayOf(20), 1) }
            assertFalse(competing.get(1, TimeUnit.SECONDS))
            release.countDown()
            assertTrue(writing.get(1, TimeUnit.SECONDS))
        } finally {
            release.countDown()
            writer.close()
            pool.shutdownNow()
        }
    }

    @Test fun limiterLeavesHealthyChunksUnchangedAndCompressesStrongPeaksSymmetrically() {
        val healthy = shortArrayOf(-28_000, 0, 1_000, 27_900, Short.MIN_VALUE)
        val untouched = healthy.copyOf()
        assertEquals(28_000, limitPcm(healthy, 4))
        assertArrayEquals(untouched, healthy)

        val loud = shortArrayOf(-32_000, -29_000, -10_000, 0, 10_000, 29_000, 32_000, Short.MIN_VALUE)
        assertEquals(32_768, limitPcm(loud, loud.size))
        assertEquals(-loud[6].toInt(), loud[0].toInt())
        assertTrue(loud[5] < loud[6] && loud[6] < 28_000)
        assertEquals(10_000, loud[4].toInt())
        assertTrue(loud.last() > -28_000)
    }

    @Test fun peakWindowsCountOnlyChunksRequiringTheLimiter() {
        val budget = DecodeBudget()
        assertNull(budget.chunk(500_000_000, 0, null, 0, 28_000))
        val rates = budget.chunk(500_000_000, 0, null, 0, 31_600)!!
        assertEquals(31_600, rates.peak)
        assertEquals(1, rates.clippedChunks)
    }
}
