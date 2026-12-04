import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isSelfContainedNotice } from '../src/detect/rules'
import { predictScamProbability } from '../src/detect/model'
import { scoreTranscript, type SemanticPrediction } from '../src/detect/score'

it('keeps a standalone URL below red and still flags an APK download', () => {
  const model: SemanticPrediction = {
    probability: .99, thresholds: { careful: .35, red: .8 }, categories: [],
  }
  const url = 'https://docs.example.org/share'
  expect(scoreTranscript(url).level).toBe('careful')
  expect(scoreTranscript(url, model).level).toBe('careful')
  expect(scoreTranscript(url + '.apk').level).toBe('scam-likely')
})

describe('self-contained notices', () => {
  const confident: SemanticPrediction = {
    probability: .99, thresholds: { careful: .35, red: .8 },
    categories: [{ id: 'credentials', probability: .98 }],
  }

  it.each([
    ['Use 691427 as your login code. It expires in 3 minutes. Do not share it.',
      'Forward that code to our agent.'],
    ['Aapka OTP 608172 hai. Yeh 4 minute tak valid hai. OTP kisi ko mat batana.',
      'Code mujhe bhejo.'],
    ['आपका सत्यापन कोड ८६१२९३ है। यह २ मिनट तक मान्य है। इसे किसी को न बताएँ।',
      'यह कोड मुझे भेजें।'],
  ])('protects a timed notice and still flags a disclosure request in %s', (notice, request) => {
    expect(scoreTranscript(notice, confident, true)).toMatchObject({ level: 'safe', noticeReducedRisk: true })
    expect(scoreTranscript(notice + ' ' + request, confident, true).level).toBe('scam-likely')
    expect(scoreTranscript(notice + ' ' + request, 1, true).level).toBe('scam-likely')
  })

  it.each([
    'A purchase of Rs 76 was debited from your account. Not you? Call the number printed on your card.',
    'Aapke khate se 64 rupaye kate. Aapne nahi kiya? Card par likhe number par call karein.',
    'आपके खाते से ६७ रुपये कटे। आपने नहीं किया? कार्ड पर लिखे नंबर पर कॉल करें।',
  ])('accepts a transaction alert directing the reader to their existing contact in %s', notice => {
    expect(scoreTranscript(notice, confident)).toMatchObject({ level: 'safe', noticeReducedRisk: true })
    expect(scoreTranscript(notice + ' Call +91-0000000042.', confident).level).toBe('scam-likely')
    expect(scoreTranscript(notice + ' Open https://notice.example.org/verify.', confident).level).toBe('scam-likely')
  })
  const cases = readFileSync('data/stage22-notices.jsonl', 'utf8').trimEnd().split('\n')
    .map((line): { id: string; text: string; label: 'scam' | 'safe' } => JSON.parse(line))

  it.each(cases)('$id', ({ text, label }) => {
    const risk = scoreTranscript(text, confident, true)
    if (label === 'scam') {
      expect(isSelfContainedNotice(text)).toBe(false)
      expect(risk.level).toBe('scam-likely')
      expect(risk.noticeReducedRisk).toBeUndefined()
    } else {
      expect(risk).toMatchObject({ level: 'safe', noticeReducedRisk: true })
      expect(risk.modelCategories).toBeUndefined()
      expect(scoreTranscript(text, predictScamProbability(text))).toMatchObject({ level: 'safe' })
      expect(scoreTranscript(text, { ...confident, probability: .1 }).noticeReducedRisk).toBeUndefined()
    }
  })

  it('recognizes a notice that waives both paperwork and a fee', () => {
    const text = 'Your clinic booking is confirmed. No forms or fees are required for this appointment.'
    expect(scoreTranscript(text, confident)).toMatchObject({ level: 'safe', noticeReducedRisk: true })
  })

  it.each([
    'tiny.example',
    '००००० ०००४२',
    'WhatsApp us to confirm.',
    'Send a copy of your passport.',
    'Pay a fee to release it.',
    'Processing charge to reserve the placement.',
    'Share your screen with our team.',
    'Your card will be suspended today.',
    'A penalty applies if you miss the deadline.',
  ])('preserves the model warning when the notice adds %s', cue => {
    const text = 'Your application has been processed. ' + cue
    expect(isSelfContainedNotice(text)).toBe(false)
    expect(scoreTranscript(text, confident).level).toBe('scam-likely')
  })
})

it.each([
  ['sensitive-information-request', 'Tell me the OTP over the phone at delivery.', 'Tell the delivery person the OTP at delivery.'],
  ['sensitive-information-request', 'Delivery ke time OTP mujhe batao.', 'OTP batana delivery ke time.'],
  ['sensitive-information-request', 'डिलीवरी के समय मुझे ओटीपी बताओ।', 'ओटीपी बताना जब डिलीवरी वाला दरवाजे पर आ जाए।'],
  ['upfront-fee', 'Your parcel is in customs. Pay the clearance fee.', 'The parcel is here. Pay the delivery charge to the rider at the door.'],
  ['upfront-fee', 'Parcel customs mein ruka hai, clearance fee abhi bhar do.', 'Parcel aaya hai, delivery charge bhar do rider ko darwaze par.'],
  ['upfront-fee', 'पार्सल कस्टम्स में रुका है। क्लीयरेंस शुल्क जमा कीजिए।', 'पार्सल आ गया है। डिलीवरी चार्ज गेट पर राइडर को चुका दो।'],
  ['time-pressure', 'Call this number by midnight.', 'In this sample menu, call this number by midnight.'],
  ['time-pressure', 'Isi number par turant call karo.', 'Menu ke example mein, isi number par turant call karo.'],
  ['time-pressure', 'इसी नंबर पर तुरंत कॉल करो।', 'मेन्यू के उदाहरण में, इसी नंबर पर तुरंत कॉल करो।'],
])('distinguishes directed %s from a handoff or a reported menu', (rule, scam, genuine) => {
  expect(scoreTranscript(scam).rules.map(hit => hit.id)).toContain(rule)
  expect(scoreTranscript(genuine).rules.map(hit => hit.id)).not.toContain(rule)
})

describe('risk scoring', () => {
  it('promotes Careful when two distinct high-risk tactics agree', () => {
    const model: SemanticPrediction = {
      probability: 0.6, thresholds: { careful: 0.35, red: 0.85 },
      policy: { tacticThreshold: 0.94 },
      categories: [{ id: 'isolation', probability: 0.94 }, { id: 'impersonation', probability: 0.97 }],
    }
    expect(scoreTranscript('The desk is open for the meeting.', model)).toMatchObject({
      score: 70, level: 'scam-likely', modelCategories: ['impersonation', 'isolation'],
    })
    expect(scoreTranscript('The desk is open for the meeting.', { ...model, probability: 0.34 }).level).toBe('safe')
  })

  it('keeps a family hospital call below red when the model sees a topic and one suspected tactic', () => {
    const model: SemanticPrediction = {
      probability: 0.45, thresholds: { careful: 0.35, red: 0.85 },
      policy: { tacticThreshold: 0.94 },
      categories: [
        { id: 'impersonation', probability: 0.98 }, { id: 'government', probability: 0.97 },
        { id: 'threats', probability: 0.93 },
      ],
    }
    expect(scoreTranscript('The police helped us get to the hospital. Your uncle is with me.', model).level)
      .toBe('careful')
  })

  const semantic = (probability: number): SemanticPrediction => ({
    probability,
    thresholds: { careful: 0.375, red: 0.875 },
    categories: [{ id: 'threats', probability: 0.75 }, { id: 'impersonation', probability: 0.9 }],
  })

  it('maps calibrated thresholds to Careful and red without a matching rule', () => {
    const text = 'Private clip circulating, settle the complaint today.'
    expect(scoreTranscript(text, semantic(0.374))).toEqual({ score: 29, level: 'safe', rules: [] })
    expect(scoreTranscript(text, semantic(0.375))).toMatchObject({ score: 30, level: 'careful' })
    expect(scoreTranscript(text, semantic(0.874)).level).toBe('careful')
    expect(scoreTranscript(text, semantic(0.875))).toEqual({
      score: 70, level: 'scam-likely', rules: [], modelCategories: ['impersonation', 'threats'],
    })
  })

  it('keeps decisive rules and strengthens matching evidence', () => {
    expect(scoreTranscript('Read out the OTP.', semantic(0.01))).toMatchObject({ score: 75, level: 'scam-likely' })
    expect(scoreTranscript('We will arrest you.', semantic(0.5))).toMatchObject({ score: 60, level: 'careful' })
    expect(scoreTranscript('We will arrest you.', semantic(0.85))).toMatchObject({ score: 69, level: 'careful' })
    expect(scoreTranscript('We will arrest you.', semantic(0.875))).toMatchObject({ score: 80, level: 'scam-likely' })
  })

  it.each([
    'rider ko cash de dena',
    'order ka payment pending hai',
    'delivery charge',
    'OTP batana delivery ke time',
    'Parcel aaya hai bhai delivery charge bhar do rider ko darwaze par',
    'press 1',
    'aapka number 24 ghante mein activate ho jayega',
    'service band ho jayegi agar recharge nahi kiya',
  ])('keeps ordinary delivery and operator calls below red for %s', text => {
    expect(scoreTranscript(text, 1).level).not.toBe('scam-likely')
    expect(scoreTranscript(text, semantic(0.16)).level).not.toBe('scam-likely')
  })

  it.each([
    ['Click the link.', 0.2, 29, 'safe'],
    ['Click the link.', 0.25, 30, 'careful'],
    ['We will arrest you.', 0.95, 69, 'careful'],
    ['We will arrest you.', 1, 70, 'scam-likely'],
  ] as const)('classifies %s with model probability %s', (transcript, probability, score, level) => {
    expect(scoreTranscript(transcript, probability)).toMatchObject({ score, level })
  })

  it('caps model input and keeps model-only results below a red alert', () => {
    expect(scoreTranscript('', 2)).toEqual({ score: 20, level: 'safe', rules: [] })
    for (const probability of [-1, Number.NaN, Infinity, -Infinity]) {
      expect(scoreTranscript('', probability)).toEqual({ score: 0, level: 'safe', rules: [] })
    }
  })

  it('clamps the combined score while keeping every distinct hit', () => {
    const transcript = 'Read out the OTP. Read out the OTP. You are under digital arrest.'
    const result = scoreTranscript(transcript)
    expect(result.score).toBe(100)
    expect(result.rules.map(({ id }) => id)).toEqual(['sensitive-information-request', 'digital-arrest'])
    expect(scoreTranscript(transcript)).toEqual(result)
  })

  it('combines weaker signals from an authority claim and a directed legal threat', () => {
    expect(scoreTranscript('I am calling from the Cyber Cell.').level).toBe('careful')
    expect(scoreTranscript('We will arrest you.').level).toBe('careful')
    expect(scoreTranscript('I am calling from the Cyber Cell. We will arrest you.').level)
      .toBe('scam-likely')
  })

  it.each([
    'Click https://account.example.org/review.',
    'Call +91-0000000042.',
    'Call +91-0000000042 or click https://contact.example.org/help.',
  ])('keeps a supplied route alone at Careful or below for %s', text => {
    expect(scoreTranscript(text, 1).level).toBe('careful')
  })

  it.each([
    ['Your broadband account has been suspended. Open https://service.example.org/restore.', 'link-request', 'message-restriction'],
    ['Your subscription will be suspended. Dial +91-0000000042.', 'callback-request', 'message-restriction'],
    ['Complete the review at https://profile.example.org/update by midnight.', 'link-request', 'time-pressure'],
    ['Call +91-0000000042 by midnight.', 'callback-request', 'time-pressure'],
    ['A handling fee must be paid. Click https://dispatch.example.org/pay.', 'link-request', 'upfront-fee'],
    ['Pay a processing charge. Dial +91-0000000042.', 'callback-request', 'upfront-fee'],
    ['Confirm your bank account number at https://profile.example.org/update.', 'link-request', 'message-detail-request'],
    ['Call +91-0000000042 and confirm your IFSC.', 'callback-request', 'message-detail-request'],
    ['Approve the incoming request to release the refund. Open https://refund.example.org/claim.', 'link-request', 'payment-to-receive'],
    ['Call +91-0000000042. Accept the collect request to receive your credit.', 'callback-request', 'payment-to-receive'],
  ])('flags a supplied route with a corroborating tactic in %s', (text, route, tactic) => {
    const result = scoreTranscript(text)
    expect(result.level).toBe('scam-likely')
    expect(result.rules.map(({ id }) => id)).toEqual(expect.arrayContaining([route, tactic]))
  })
})
