import { describe, expect, it } from 'vitest'
import { calibratedCallFeatureNames, callFeatureNames } from '../src/detect/call-aggregator'
import { inspectCallWindow, LiveCallDecision, scoreLiveFallback } from '../src/detect/live-call'
import { scoreTranscript, type LiveCallPolicy, type SemanticPrediction } from '../src/detect/score'

const policy: LiveCallPolicy = { count: 2, modelScore: 70, weakScore: 30, tacticThreshold: .94, weakMatch: false, splitRules: false }
const signal = (probability: number, agree = false): SemanticPrediction => ({ probability, thresholds: { careful: .4, red: .8 },
  categories: [{ id: 'impersonation', probability: .97 }, { id: 'isolation', probability: agree ? .98 : .5 }] })
const contextual = (id: SemanticPrediction['categories'][number]['id']): SemanticPrediction => ({
  ...signal(.9), categories: [{ id, probability: .95 }],
  policy: { aggregator: { version: 2, features: calibratedCallFeatureNames, minAction: .6, minSupport: .7,
    weights: calibratedCallFeatureNames.map(name => name === 'secondMax' ? 6 : 0), bias: -3, careful: .3, red: .7 } },
})
const withVeto = (genuineProbability: number): SemanticPrediction => ({
  ...contextual('credentials'), genuineProbability,
  policy: { aggregator: { version: 1, features: callFeatureNames,
    weights: callFeatureNames.map(name => name === 'secondMax' ? 6 : 0), bias: -3, careful: .3, red: .7 },
  genuineVeto: { confidence: .8 } },
})

describe('live-call decision', () => {
  it.each([
    ['Send me your OTP now.', 'Give me the code you got in that message.', 'sensitive-information-request'],
    ['Mujhe apna UPI PIN batao.', 'OTP delivery ke time rider ko batana.', 'sensitive-information-request'],
    ['मुझे अपना सीवीवी बताइए।', 'यूपीआई पिन भरने की माँग आए तो वह रिफंड के लिए नहीं।', 'sensitive-information-request'],
    ['You are under digital arrest.', 'The news said digital arrest is a scam.', 'digital-arrest'],
    ['Transfer your money to a safe account.', 'The branch finished its account verification.', 'protected-account-transfer'],
    ['Install AnyDesk so I can see your bank account.', 'Install AnyDesk for the computer class.', 'remote-access-install'],
  ])('classifies a direct risky instruction and a near miss for %s', (hit, near, id) => {
    const first = new LiveCallDecision().score(inspectCallWindow(hit, null), 0, false)
    expect(first).toMatchObject({ level: 'scam-likely', callEvidence: [{ window: 1, ruleIds: [id], tactics: [] }] })
    expect(new LiveCallDecision().score(inspectCallWindow(near, null), 0, false).level).not.toBe('scam-likely')
  })

  it('pairs different weak rule groups and vetoes the pair when both model windows are below Careful', () => {
    const call = new LiveCallDecision()
    const impersonation = 'I am calling from the police.'
    const secrecy = 'Do not tell your family.'
    expect(call.score(inspectCallWindow(impersonation, signal(.05)), 1000, true, policy).level).toBe('careful')
    expect(call.score(inspectCallWindow(secrecy, signal(.05)), 5000, true, policy).level).toBe('careful')
    expect(call.score(inspectCallWindow(secrecy, signal(.65)), 5000, true, policy)).toMatchObject({
      level: 'scam-likely', callEvidence: [{ window: 1, ruleIds: ['official-impersonation'] },
        { window: 2, ruleIds: ['secrecy-demand'], tactics: ['impersonation', 'isolation'] }],
    })
  })

  it('corroborates one weak rule with a different finalized model window and explains both', () => {
    const call = new LiveCallDecision()
    call.score(inspectCallWindow('I am calling from the police.', signal(.15)), 1000, true, policy)
    const next = inspectCallWindow('The clerk will be here shortly.', signal(.6))
    expect(call.score(next, 9000, false, policy).level).toBe('careful')
    expect(call.score(next, 9000, true, policy)).toMatchObject({ level: 'scam-likely', callEvidence: [
      { window: 1, ruleIds: ['official-impersonation'], tactics: [] },
      { window: 2, ruleIds: [], tactics: ['impersonation', 'isolation'] },
    ] })
  })

  it('keeps a weak rule at Careful when its own and adjacent model windows are low', () => {
    const call = new LiveCallDecision()
    call.score(inspectCallWindow('I am calling from the police.', signal(.05)), 1000, true, policy)
    call.score(inspectCallWindow('The first line is quiet.', signal(.05)), 5000, true, policy)
    const result = call.score(inspectCallWindow('They have found the next folder.', signal(.65)), 9000, true, policy)
    expect(result).toMatchObject({ level: 'careful' })
    expect(result.callEvidence).toBeUndefined()
  })

  it('needs distinct recent final windows for model-only red', () => {
    const call = new LiveCallDecision()
    const first = inspectCallWindow('The blue folder is open.', signal(.91))
    const second = inspectCallWindow('The next folder is in view.', signal(.89))
    expect(call.score(first, 0, true, policy).level).toBe('careful')
    expect(new LiveCallDecision().score(first, 0, true, { ...policy, count: 1 }).level).toBe('careful')
    expect(call.score(first, 1000, true, policy).level).toBe('careful')
    expect(call.score(second, 4000, false, policy).level).toBe('careful')
    expect(call.score(second, 61000, true, policy).level).toBe('careful')
    expect(call.score(first, 62000, true, policy).callEvidence?.map(item => item.window)).toEqual([2, 3])
    expect(scoreTranscript('The blue folder is open.', signal(.91)).level).toBe('scam-likely')
  })

  it('pairs a binary-red window with tactic agreement in a different window', () => {
    const call = new LiveCallDecision()
    expect(call.score(inspectCallWindow('First instruction', signal(.91, true)), 1000, true, policy).level).toBe('careful')
    expect(call.score(inspectCallWindow('This is the next item', signal(.6, true)), 9000, true, policy)).toMatchObject({
      level: 'scam-likely', callEvidence: [{ window: 1 }, { window: 2, tactics: ['impersonation', 'isolation'] }],
    })
  })

  it('uses corroborating rules in fallback and retains one Careful level while semantic inference is pending', () => {
    const cue = inspectCallWindow('I am calling from the police.')
    const next = 'Do not tell your family.'
    const call = new LiveCallDecision()
    call.score(cue, 1000, true)
    expect(call.score(inspectCallWindow(next, null), 5000, true).level).toBe('careful')
    expect(call.score(inspectCallWindow(next), 5000, true).level).toBe('scam-likely')
  })

  it.each(['banking', 'loans', 'courier', 'utilities', 'jobs-investment', 'prizes', 'urgency'] as const)(
    'keeps the %s head below red without action evidence', id => {
      const call = new LiveCallDecision()
      call.score(inspectCallWindow('The page is ready.', contextual(id)), 1000, true)
      expect(call.score(inspectCallWindow('The next screen is open.', contextual(id)), 8000, true).level).toBe('careful')
    })

  it('requires two distinct clean predictions for a warning based on calibrated model heads', () => {
    const model = contextual('credentials')
    const call = new LiveCallDecision()
    const first = inspectCallWindow('The page is ready.', model)
    const second = inspectCallWindow('The next screen is open.', model)
    expect(call.score(first, 1000, true).level).toBe('safe')
    expect(call.score(first, 4500, true).level).toBe('careful')
    expect(call.score(second, 8000, false).level).toBe('careful')
    expect(call.score(second, 8000, true)).toMatchObject({ level: 'scam-likely', rules: [], callEvidence: [
      { window: 1, ruleIds: [], tactics: ['credentials'] }, { window: 2, ruleIds: [], tactics: ['credentials'] },
    ] })
    call.reset()
    call.score(inspectCallWindow('They said to read the code from the message.', model), 1000, true)
    const topic = contextual('banking')
    call.score(inspectCallWindow('The page is ready.', topic), 4000, true)
    expect(call.score(inspectCallWindow('The next screen is open.', topic), 8000, true).level).toBe('careful')
  })

  it('bounds density-related features for the calibrated policy', () => {
    const call = new LiveCallDecision()
    for (let index = 0; index < 10; index++) {
      call.score(inspectCallWindow(`View ${index} is open.`, contextual('banking')), index * 2000, true)
    }
    const count = calibratedCallFeatureNames.indexOf('modeledWindows')
    expect(call.prefix(18_000).values[count]).toBe(10)
    expect(call.prefix(18_000, 2).values[count]).toBe(6)
  })

  it('vetoes a model-only red across genuine finals and allows a later high-risk warning', () => {
    const call = new LiveCallDecision()
    const genuine = withVeto(.95)
    call.score(inspectCallWindow('The page is open.', genuine), 1000, true)
    expect(call.score(inspectCallWindow('There are choices below.', genuine), 6000, true).level).toBe('careful')
    expect(call.score(inspectCallWindow('The final choice is ready.', withVeto(.1)), 10000, true).level).toBe('scam-likely')
  })

  it('preserves instant and rule-backed reds despite genuine evidence', () => {
    const call = new LiveCallDecision()
    const genuine = withVeto(.95)
    expect(call.score(inspectCallWindow('Tell me your UPI PIN.', genuine), 0, false).level).toBe('scam-likely')
    call.score(inspectCallWindow('I am calling from the police.', genuine), 1000, true)
    expect(call.score(inspectCallWindow('The page is open.', genuine), 6000, true)).toMatchObject({
      level: 'scam-likely', rules: [expect.objectContaining({ id: 'official-impersonation' })],
    })
  })

  it('caps a timed service notice in rolling fallback and retains direct requests', () => {
    expect(scoreLiveFallback('Your electricity will be disconnected today.', .5)).toMatchObject({
      level: 'careful', score: 69, rules: [{ id: 'time-pressure' }, { id: 'service-shutoff' }],
    })
    expect(scoreLiveFallback('Tell me your UPI PIN.', 0)).toMatchObject({ level: 'scam-likely' })
  })
})
