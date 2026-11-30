package org.callguard.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CloudOpinionTest {
    @Test fun spokenNumberFixturesMatchWeb() {
        val fixtures = generateSequence(File(System.getProperty("user.dir"))) { it.parentFile }
            .map { it.resolve("tests/fixtures/cloud-spoken-numbers.tsv") }
            .first(File::isFile)
        fixtures.forEachLine { row ->
            val (input, expected) = row.split('\t')
            assertEquals(input, expected, redactCallText(input))
            assertEquals(expected, redactCallText(expected))
        }
    }

    @Test fun longDictatedRunRedactsWithoutRecursion() {
        assertEquals("[number]", redactCallText("one ".repeat(4000) + "two"))
    }

    @Test fun redactionMatchesWebForEnglishHindiAndHinglish() {
        val examples = mapOf(
            "Email person+test@example.com, UPI test@bank, card 1111-2222 3333-4444" to
                "Email [email], UPI [upi], card [number]",
            "ओटीपी १२-३, आधार १२३४ ५६७८ ९०१२ और पैन ABCDE१२३४F" to
                "ओटीपी [number], आधार [number] और पैन [number]",
            "PAN abcde 1234 f, apna 1–२-3 bhejo. https://www.example.org/account/private?pin=543#extra" to
                "PAN [number], apna [number] bhejo. [link: www.example.org]",
            "ईमेल डाक@उदाहरण.भारत और यूपीआई खाता@बैंक; portal.example.org/a?x=7" to
                "ईमेल [email] और यूपीआई [upi]; [link: portal.example.org]",
            "Visit //example.org/customer's-page?secret=value" to "Visit [link: example.org]",
            "Pay at upi://pay?pa=name@bank&pn=Private or write mailto:person@example.org?subject=private" to
                "Pay at [link: pay] or write [link]",
        )
        examples.forEach { (input, expected) ->
            assertEquals(expected, redactCallText(input))
            assertEquals(expected, redactCallText(expected))
        }
        val excerpt = cloudExcerpt("x ".repeat(1200) + "123-45")
        assertTrue(excerpt.length <= 2000)
        assertTrue(excerpt.endsWith("[number]"))
    }

    @Test fun automaticRequestsNeedTwoCarefulFinalsAndShareManualQuota() {
        val policy = CloudPolicy()
        policy.record(0, RiskLevel.CAREFUL)
        policy.record(0, RiskLevel.CAREFUL)
        assertFalse(policy.take(0, 1, RiskLevel.CAREFUL, false))
        policy.record(1000, RiskLevel.CAREFUL)
        assertFalse(policy.take(1000, 2, RiskLevel.SCAM_LIKELY, false))
        assertTrue(policy.take(1000, 2, RiskLevel.CAREFUL, false))
        assertFalse(policy.take(2000, 3, RiskLevel.CAREFUL, true))
        assertFalse(policy.take(31_000, 2, RiskLevel.CAREFUL, true))
        for (i in 1L..4L) assertTrue(policy.take(1000 + i * 30_000, 2 + i, RiskLevel.SAFE, true))
        assertFalse(policy.take(151_000, 7, RiskLevel.SAFE, true))
        val expired = CloudPolicy()
        expired.record(0, RiskLevel.CAREFUL)
        expired.record(60_001, RiskLevel.CAREFUL)
        assertFalse(expired.take(60_001, 2, RiskLevel.CAREFUL, false))
    }

    @Test fun onlyConsentedFinalsAreKeptAndAreClearedOnRevocation() {
        val off = SpeechStreams(listOf(CallLanguage.EN))
        off.receive(CallLanguage.EN, "hello", true, 2000)
        assertTrue(off.snapshot().cloudFinals.isEmpty())
        val on = SpeechStreams(listOf(CallLanguage.EN, CallLanguage.HI), cloudEnabled = true)
        on.receive(CallLanguage.EN, "hello", false, 1000)
        assertTrue(on.snapshot().cloudFinals.isEmpty())
        on.receive(CallLanguage.EN, "hello", true, 2000)
        on.receive(CallLanguage.HI, "नमस्ते", true, 3000)
        assertEquals(2, on.snapshot().cloudFinals.size)
        on.disableCloud()
        on.receive(CallLanguage.EN, "goodbye", true, 4000)
        assertTrue(on.snapshot().cloudFinals.isEmpty())
    }

    @Test fun cloudRedClearsOnStopAndPreservesAnIndependentLocalWarning() {
        val state = GuardState()
        state.updateCall(true)
        assertTrue(state.tap(SessionKind.CALL, 0))
        state.microphoneStarted(1)
        state.scored(Risk(42, RiskLevel.CAREFUL, emptyList()))
        state.cloudWarning()
        assertEquals(RiskLevel.SCAM_LIKELY, state.risk?.level)
        state.stop(keepAlert = true)
        assertEquals(null, state.risk)

        assertTrue(state.tap(SessionKind.CALL, 2000))
        state.microphoneStarted(2001)
        state.cloudWarning()
        state.scored(Risk(91, RiskLevel.SCAM_LIKELY, emptyList()))
        state.stop(keepAlert = true)
        assertEquals(91, state.risk?.score)
    }
}
