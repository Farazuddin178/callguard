package org.callguard.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LiveCallPolicyTest {
    @Test fun generatedScorerProvidesEveryLivePolicyDecisionAndItsWindows() {
        val scorer = File("src/main/assets/detect.js").absolutePath
        val script = """
            const vm = require('node:vm')
            const ctx = vm.createContext({})
            vm.runInContext(require('node:fs').readFileSync(process.argv[1], 'utf8'), ctx)
            const policy = {live:{count:2,modelScore:70,weakScore:30,tacticThreshold:.94,weakMatch:false,splitRules:false}}
            const signal = (probability, pair = false) => JSON.stringify({probability, thresholds:{careful:.4,red:.8},
              categories:[{id:'threats',probability:.99}].concat(pair ? [{id:'impersonation',probability:.98}] : []), policy})
            const score = (text, model, at, final, epoch) => ctx.CallGuardDetect.scoreCall(text, 'en', model, at, final, epoch)
            const print = risk => console.log(risk.level + '|' + (risk.callEvidence || [])
              .map(item => item.window + ':' + item.ruleIds.concat(item.tactics).join(',')).join(';'))
            print(score('Send me your OTP now.', null, 100, false, 1))
            print(score('I am calling from the police.', signal(.05), 100, true, 2))
            print(score('Do not tell your family.', signal(.05), 3000, true, 2))
            print(score('Do not tell your family.', signal(.6), 3000, true, 2))
            score('I am calling from the police.', signal(.05), 100, true, 3)
            print(score('The next folder is open.', signal(.6), 4000, true, 3))
            print(score('The earlier folder is open.', signal(.9), 100, true, 4))
            print(score('The next folder is open.', signal(.9), 200, false, 4))
            print(score('The next folder is open.', signal(.9), 300, true, 4))
            print(score('The next folder is open.', signal(.9), 400, true, 5))
            print(score('The earlier folder is open.', signal(.9, true), 100, true, 6))
            print(score('The next folder is open.', signal(.6, true), 3000, true, 6))
            const rolling = 'I am calling from the police. Do not tell your family.'
            print(ctx.CallGuardDetect.score(rolling, 'en'))
            score('I am calling from the police.', signal(.01), 100, true, 7)
            print(score('Do not tell your family.', signal(.01), 3000, true, 7))
            print(ctx.CallGuardDetect.score(rolling, 'en'))
        """.trimIndent()
        val process = ProcessBuilder("node", "-e", script, scorer).redirectErrorStream(true).start()
        val output = process.inputStream.bufferedReader().use { it.readText().trim() }
        assertEquals(output, 0, process.waitFor())
        assertEquals(listOf(
            "scam-likely|1:sensitive-information-request",
            "careful|",
            "careful|",
            "scam-likely|1:official-impersonation;2:secrecy-demand,threats",
            "scam-likely|1:official-impersonation;2:threats",
            "careful|",
            "careful|",
            "scam-likely|1:threats;2:threats",
            "careful|",
            "careful|",
            "scam-likely|1:threats,impersonation;2:impersonation,threats",
            "scam-likely|",
            "careful|",
            "scam-likely|",
        ), output.lines())
    }

    @Test fun warningKeepsTheFirstTriggeringWindowsAcrossLaterAndroidUpdates() {
        val state = GuardState()
        assertTrue(state.tap(SessionKind.PRACTICE, 0))
        state.microphoneStarted(0)
        val evidence = listOf(CallWindowReason(2, "First cue"), CallWindowReason(4, "Corroborating tactic"))
        state.scored(Risk(70, RiskLevel.SCAM_LIKELY, emptyList(), callEvidence = evidence))
        state.scored(Risk(75, RiskLevel.SCAM_LIKELY, emptyList(), callEvidence = listOf(CallWindowReason(5, "Later cue"))))
        assertEquals(evidence, state.risk?.callEvidence)
        assertEquals(evidence.map { it.explanation }, state.risk?.reasons?.map { it.explanation })
        assertEquals(Overlay.RED, state.overlay(false))
    }
}
