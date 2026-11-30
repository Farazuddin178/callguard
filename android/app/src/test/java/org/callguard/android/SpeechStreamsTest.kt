package org.callguard.android

import org.junit.Assert.*
import org.junit.Test

class SpeechStreamsTest {
    @Test fun rollingFallbackCombinesRecentUtterancesAndExpiresOlderFinals() {
        val speech = SpeechStreams(listOf(CallLanguage.EN))
        speech.receive(CallLanguage.EN, "I am calling from the police", true, 1)
        speech.receive(CallLanguage.EN, "Do not tell your family", false, 52_000)
        assertEquals("I am calling from the police Do not tell your family", speech.snapshot().candidates().single().text)
        speech.receive(CallLanguage.EN, "Good morning", false, 61_000)
        assertEquals("Good morning", speech.snapshot().candidates().single().text)
    }
    @Test fun setupPutsEnglishAlongsideHindi() {
        assertEquals(listOf(CallLanguage.EN), CallLanguage.EN.requestedModels())
        assertEquals(listOf(CallLanguage.HI, CallLanguage.EN), CallLanguage.HI.requestedModels())
    }

    @Test fun pillDistinguishesMissingHindiFromEnglishPausedByFallback() {
        assertEquals(HearingStatus(listOf(CallLanguage.EN), listOf(CallLanguage.HI)),
            hearingStatus(CallLanguage.HI, setOf(CallLanguage.EN), listOf(CallLanguage.EN)))
        assertEquals(HearingStatus(listOf(CallLanguage.HI), emptyList(), englishPaused = true),
            hearingStatus(CallLanguage.HI, CallLanguage.HI.requestedModels().toSet(), listOf(CallLanguage.HI)))
    }

    @Test fun mixedPartialsProduceIndividualAndUnionCandidatesBeforeEitherFinal() {
        val speech = SpeechStreams(CallLanguage.HI.requestedModels())
        speech.receive(CallLanguage.HI, "हमें बताएं", false, 100)
        speech.receive(CallLanguage.EN, "your password", false, 200)
        assertEquals(listOf(
            SpeechInput("हमें बताएं", 100), SpeechInput("your password", 200),
            SpeechInput("हमें बताएं\nyour password", 200),
        ), speech.snapshot().candidates())
        assertEquals(200L, speech.snapshot().heardAt)

        speech.receive(CallLanguage.HI, "हमें बताइए", true, 300)
        assertEquals("हमें बताइए\nyour password", speech.snapshot().candidates().last().text)
        speech.drop(CallLanguage.EN)
        assertEquals(listOf(SpeechInput("हमें बताइए", 300)), speech.snapshot().candidates())
        speech.clear()
        assertTrue(speech.snapshot().candidates().isEmpty())
        assertEquals(0L, speech.snapshot().heardAt)
    }

    @Test fun identicalHypothesesDoNotCreateAnArtificialRepeat() {
        val speech = SpeechStreams(CallLanguage.HI.requestedModels())
        speech.receive(CallLanguage.HI, "otp", false, 100)
        speech.receive(CallLanguage.EN, "otp", false, 200)
        assertEquals(listOf(SpeechInput("otp", 100)), speech.snapshot().candidates())
    }

    @Test fun finalReplacesAnIdenticalPartialAndSecondaryFinalDoesNotCountTwice() {
        val speech = SpeechStreams(CallLanguage.HI.requestedModels())
        speech.receive(CallLanguage.HI, "first phrase", false, 100)
        assertNull(speech.snapshot().latestFinal)
        assertTrue(speech.receive(CallLanguage.HI, "first phrase", true, 100))
        speech.receive(CallLanguage.EN, "translated phrase", true, 120)
        assertEquals(SpeechInput("first phrase", 100), speech.snapshot().latestFinal)
        speech.clear()
        assertNull(speech.snapshot().latestWindow)
        assertNull(speech.snapshot().latestFinal)
    }

    @Test fun bestCandidateWinsAndReasonsFromEveryCandidateRemain() {
        val authority = Reason("authority", "first reason")
        val secret = Reason("secret", "second reason")
        val link = Reason("link", "third reason")
        val main = TimedRisk(Risk(40, RiskLevel.CAREFUL, listOf(authority)), 10)
        val english = TimedRisk(Risk(85, RiskLevel.SCAM_LIKELY, listOf(secret)), 20)
        val union = TimedRisk(Risk(90, RiskLevel.SCAM_LIKELY, listOf(secret, link)), 30)
        assertEquals(TimedRisk(Risk(85, RiskLevel.SCAM_LIKELY, listOf(authority, secret)), 20),
            mergeRisks(listOf(main, english)))
        assertEquals(TimedRisk(Risk(90, RiskLevel.SCAM_LIKELY, listOf(authority, secret, link)), 30),
            mergeRisks(listOf(main, english, union)))
    }

    @Test fun pillShowsOnlyTheLastFourWordsPerActiveLanguage() {
        val streams = SpeechStreams(CallLanguage.HI.requestedModels())
        streams.receive(CallLanguage.HI, "एक दो तीन चार पाँच", false, 100)
        streams.receive(CallLanguage.EN, "old   one\u00a0two three four", false, 110)
        val snapshot = streams.snapshot()
        assertEquals(listOf(
            PillWords(CallLanguage.HI, "दो तीन चार पाँच"),
            PillWords(CallLanguage.EN, "one two three four"),
        ), pillWords(true, snapshot.streams))
        assertTrue(pillWords(false, snapshot.streams).isEmpty())
        streams.clear()
        assertTrue(pillWords(true, streams.snapshot().streams).isEmpty())
    }

    @Test fun fallbackRemovesEnglishWordsAndPillBoundsLongTokens() {
        val streams = SpeechStreams(CallLanguage.HI.requestedModels())
        streams.receive(CallLanguage.HI, "x".repeat(120), false, 100)
        streams.receive(CallLanguage.EN, "another word", false, 100)
        streams.drop(CallLanguage.EN)
        assertEquals(listOf(PillWords(CallLanguage.HI, "x".repeat(72))),
            pillWords(true, streams.snapshot().streams))
    }

    @Test fun twoSlowAudioWindowsDropTheExtraDecoderWhileSingleDecoderContinues() {
        val budget = DecodeBudget()
        assertEquals(DecodeRates(600, 850, 950, 100, false),
            budget.chunk(1_000_000_000, 600_000_000, 850_000_000, 950_000_000, 100))
        assertEquals(DecodeRates(500, 800, 910, 88, true),
            budget.chunk(1_000_000_000, 500_000_000, 800_000_000, 910_000_000, 88))
        assertEquals(DecodeRates(500, null, 510, 90, false),
            budget.chunk(1_000_000_000, 500_000_000, null, 510_000_000, 90))
    }

    @Test fun throttleOffersTheFirstPartialImmediatelyAndTheLatestAtTwoHundredMs() {
        val throttle = ScoreThrottle(200)
        throttle.changed()
        assertEquals(0L, throttle.remaining(100))
        assertTrue(throttle.take(100))
        throttle.changed()
        assertNull(throttle.remaining(110))
        throttle.finished()
        assertEquals(1L, throttle.remaining(299))
        assertTrue(throttle.take(300))
    }
}
