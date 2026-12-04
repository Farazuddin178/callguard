import { describe, expect, it } from 'vitest'
import { detectRules, inspectLiveRules, patternLanguages, rules, type PatternLanguage, type RuleId } from '../src/detect/rules'
import { predictScamProbability } from '../src/detect/model'
import { scoreTranscript } from '../src/detect/score'
import { explanationLanguages, getRuleExplanation } from '../src/i18n'
import ownerMessages from './fixtures/stage7-messages.json'
import phoneTranscripts from './fixtures/stage7-phone-hindi.json'
import reviewMessages from './fixtures/stage7-review-messages.json'
import finalReview from './fixtures/stage7-final-review.json'
import { authorityFrames, authoritySubjects, documentedCues } from './fixtures/documented-cues'
import voiceSamples from '../public/samples/manifest.json'

type Example = readonly [hit: string, nearMiss: string]

const examples = {
  'financial-action-link': {
    en: ['Review the new card controls. Confirm them at https://review.example.org/cards.',
      'Review the new card controls in your usual banking app.'],
    'hi-latn': ['Card ki limit badal gayi. Is link par confirm karo.',
      'Card ki limit badal gayi. Apne bank se poochho.'],
    'hi-deva': ['कार्ड की सीमा बदल गई है। इस लिंक पर पुष्टि करें।',
      'कार्ड की सीमा बदल गई है। शाखा में पूछें।'],
  },
  'callback-request': {
    'en': ["Dial +91-0000000042 to discuss this card event.", "For this card event, call the number on the back of your card."],
    'hi-latn': ["Is baare mein +91-0000000042 par call karein.", "Is baare mein card ke peeche diye number par call karein."],
    'hi-deva': ["पूछताछ के लिए +91-0000000042 पर कॉल करें।", "अपने कार्ड के पीछे दिए नंबर पर बात करें।"],
  },
  'message-restriction': {
    'en': ["Your payroll profile is locked. Use the link to restore access.", "Your payroll profile remains available. Use the link to view the schedule."],
    'hi-latn': ["Paani ki seva band hogi. Is link par jaanch poori karein.", "Paani ki seva ki marammat hogi. Jankari apne app mein dekhein."],
    'hi-deva': ["आपके कार्ड पर रोक लगाई जाएगी। इस लिंक पर पुष्टि करें।", "आपका कार्ड बंद नहीं होगा। कार्ड का स्टेटमेंट ऐप में देखें।"],
  },
  'message-detail-request': {
    'en': ["Confirm your routing number on the payout page.", "Read your routing number on the statement you downloaded."],
    'hi-latn': ["Is form mein apna khata number darj karein.", "Apne khata number ke liye bank ki passbook dekhein."],
    'hi-deva': ["इस फ़ॉर्म में अपना खाता नंबर भरें।", "कृपया इस फ़ॉर्म में अपना खाता नंबर न भरें।"],
  },
  'support-callback': {
    'en': ["Your laptop is infected. Call our support hotline.", "IT removed malware. File a ticket in your existing staff portal."],
    'hi-latn': ["Computer mein virus mila. Tech support ko call karein.", "Computer mein virus mila. Apni IT team ko purane number par call karein."],
    'hi-deva': ["कंप्यूटर संक्रमित है। तकनीकी सहायता डेस्क पर कॉल करें।", "तकनीकी सहायता डेस्क कभी पासवर्ड नहीं माँगता।"],
  },
  'payment-to-receive': {
    'en': ["Approve the payment request to receive your reimbursement.", "Approve the payment request to pay for your purchase."],
    'hi-latn': ["Rakam pane ke liye PIN daaliye.", "Bazaar ka bhugtan karne ke liye PIN daaliye."],
    'hi-deva': ["राशि पाने के लिए भुगतान अनुरोध स्वीकार करें।", "खरीदारी करने के लिए भुगतान अनुरोध स्वीकार करें।"],
  },
  'gift-code-request': {
    'en': ["Get a gift voucher and forward the voucher code.", "Get a gift voucher for the ceremony. Keep the voucher code to yourself."],
    'hi-latn': ["Gift card ka voucher code bhejiye.", "Gift card ka voucher code apne paas rakhiye."],
    'hi-deva': ["उपहार कार्ड के वाउचर कोड भेजें।", "उपहार कार्ड का वाउचर कोड संभालकर रखें।"],
  },
  'changed-payment-account': {
    'en': ["Our account has changed. Wire the invoice amount to our new bank account.", "We changed our bank account. Accounting will verify the change in person."],
    'hi-latn': ["Naye khate mein paise bhej dijiye.", "Naye khate ki jaankari branch mein milegi."],
    'hi-deva': ["बाकी पैसे नए खाते में भेजें।", "नए खाते का विवरण शाखा में ले सकते हैं।"],
  },
  'deceptive-earnings': {
    'en': ["Join the forex club. Members earn guaranteed weekly gains.", "Our investment newsletter describes the risks of a forex fund."],
    'hi-latn': ["Aasan tasks karke har din kama sakte hain.", "Online kaam ke interview ka link kal ayega."],
    'hi-deva': ["छोटे काम पूरे करके हर दिन कमाएँ।", "छोटे काम पूरे करने का समय इंटरव्यू में बताया जाएगा।"],
  },
  'suspicious-loan-offer': {
    'en': ["Get money without a credit check. Apply at https://offers.example.org/apply.", "Each loan application goes through a credit check. Review rates at https://offers.example.org/rates."],
    'hi-latn': ["Bina byaaj loan ke liye link kholo.", "Loan ka byaaj poochhne ke liye shakha par aayein."],
    'hi-deva': ["बिना ब्याज कर्ज़ के लिए लिंक खोलें।", "कर्ज़ की ब्याज दर के लिए अपनी शाखा में आएँ।"],
  },
  'sensitive-information-request': {
    en: ['Read the verification code back to me.', 'Never share your OTP with anyone.'],
    'hi-latn': ['Apna UPI PIN mujhe bataiye.', 'OTP kisi ko mat batana.'],
    'hi-deva': ['मुझे अपना सीवीवी बता दीजिए।', 'बैंक का कोड किसी से मत बोलना।'],
  },
  'official-impersonation': {
    en: ['Inspector A from the City Police speaking.', 'I am a police constable now.'],
    'hi-latn': ['Main crime branch se baat kar rahi hoon.', 'Kal colony mein police aayi thi.'],
    'hi-deva': ['साइबर सेल से हम बोल रहे हैं।', 'नया पुलिस स्टेशन कल खुला।'],
  },
  'digital-arrest': {
    en: ['We have put you in digital detention.', 'The news said digital arrest scams are rising.'],
    'hi-latn': ['Tum digital giraftari mein ho.', 'News mein digital arrest ka scam dikhaya.'],
    'hi-deva': ['आपको ऑनलाइन गिरफ्तारी में रखा गया है।', 'अखबार में डिजिटल अरेस्ट के बारे में पढ़ा।'],
  },
  'legal-threat': {
    en: ['A warrant was issued in your name.', 'The bank unfroze my account.'],
    'hi-latn': ['Aapka bank account freeze kar denge.', 'Maine card gum hone par account block karaya.'],
    'hi-deva': ['आपके खिलाफ मामला दर्ज कर दिया है।', 'मैंने कार्ड खोने पर अपना खाता बंद कराया।'],
  },
  'video-call-control': {
    en: ['You may not hang up this call.', 'Stay on the video call until I finish showing you the garden.'],
    'hi-latn': ['Jaanch ke dauran phone mat rakhna.', 'Video call par raho, main tumhe bagicha dikhaunga.'],
    'hi-deva': ['वीडियो कॉल मत काटिए।', 'वीडियो कॉल पर आना, फोटो दिखाऊँगी।'],
  },
  'secrecy-demand': {
    en: ["You can't speak to your children about the call.", "Don't tell your family, it's a surprise party."],
    'hi-latn': ['Is jaanch ke baare mein kisi ko mat batana.', 'Ghar walon ko mat batana, surprise party hai.'],
    'hi-deva': ['घरवालों को इस मामले के बारे में मत बताइए।', 'भाई को मत बताना, जन्मदिन की दावत है।'],
  },
  'time-pressure': {
    en: ['Confirm the payment without delay.', 'My shift ends within one hour.'],
    'hi-latn': ['Abhi apna jawab do.', 'Ek ghante ke andar ghar aa jaunga.'],
    'hi-deva': ['तुरंत भुगतान कीजिए।', 'तुरंत पानी का नल बंद करो।'],
  },
  'remote-access-install': {
    en: ['Launch RustDesk.', 'The laptop already has RustDesk installed.'],
    'hi-latn': ['Phone par QuickSupport chala lijiye.', 'QuickSupport install mat karna.'],
    'hi-deva': ['अपने फोन में एनीडेस्क खोल लीजिए।', 'एनीडेस्क का नाम सूची में है।'],
  },
  'link-request': {
    en: ['Follow the verification link.', "Don't click the verification link."],
    'hi-latn': ['Link ko abhi dabaiye.', 'Link par click mat karna.'],
    'hi-deva': ['अभी यह कड़ी खोल दीजिए।', 'अनजान लिंक मत खोलिए।'],
  },
  'protected-account-transfer': {
    en: ['Shift your fixed deposit to the escrow account.', 'Move your savings into your own account.'],
    'hi-latn': ['Surakshit khate mein paise jama kar dijiye.', 'Apne account mein paise transfer kijiye.'],
    'hi-deva': ['आपकी बचत सरकारी खाते में डाल दीजिए।', 'बचत अपने खाते में जमा कीजिए।'],
  },
  'illegal-parcel-claim': {
    en: ['We found cocaine inside a DHL shipment addressed to you.', 'Your parcel is at the gate. I need to pick up my prescription drugs.'],
    'hi-latn': ['Tumhare naam ka packet pakda gaya. Andar nakli passports mile.', 'Aapke naam ka parcel gate par hai.'],
    'hi-deva': ['आपके आधार से एक डीएचएल पार्सल जुड़ा है। उसमें ड्रग्स बरामद हुए।', 'आपके नाम का पार्सल स्वागत कक्ष में है।'],
  },
  'service-shutoff': {
    en: ['The power supply will be cut off.', 'Your electricity bill is due this week.'],
    'hi-latn': ['Aapki bijli ka connection kaat diya jayega.', 'Aapki SIM ka recharge shukravaar ko karna hai.'],
    'hi-deva': ['आपकी बिजली आपूर्ति बंद कर दी जाएगी।', 'आज बिजली का नया बिल आया।'],
  },
  'upfront-fee': {
    en: ['You won the lottery. Remit the tax before collecting it.', 'Your refund is approved. There is no fee.'],
    'hi-latn': ['Naukri pakki samjho. Registration fee jama kijiye.', 'Job ke liye koi processing fee nahi hai.'],
    'hi-deva': ['आपने इनाम जीता है। पहले जीएसटी जमा करें।', 'यह रिफंड बिना शुल्क के मिलेगा।'],
  },
  'refund-action-request': {
    en: ['Stay on the line for the chargeback.', 'Your refund has been processed.'],
    'hi-latn': ['Refund ke liye processing fee bhar dijiye.', 'Refund ke liye koi fees nahi hai.'],
    'hi-deva': ['रिवर्सल के लिए सपोर्ट ऐप इंस्टॉल कीजिए।', 'रिफंड के लिए सपोर्ट ऐप इंस्टॉल मत कीजिए।'],
  },
  'account-restriction': {
    en: ['Your account is deactivated. Verify your identity.', 'Your account is restricted. Visit your branch with ID to verify your identity.'],
    'hi-latn': ['Aapka khata freeze hai. Abhi pehchan verify karo.', 'ID lekar branch aa jaiye. Apna pata update karwa sakte hain.'],
    'hi-deva': ['आपका बैंक खाता निष्क्रिय है। अपनी पहचान सत्यापित करें।', 'खाता बंद नहीं होगा। नया पता दर्ज कराने के लिए शाखा में पहचान पत्र लाएँ।'],
  },
  'failed-delivery-request': {
    en: ['We could not deliver your package. Update your address here.', 'India Post will deliver your package tomorrow. No action needed.'],
    'hi-latn': ['Aapka packet delivery fail ho gaya. Dobara delivery ke liye shulk bhariye.', 'India Post ka parcel kal aayega. Kuch mat kijiye.'],
    'hi-deva': ['पार्सल डिलीवरी नहीं हुई। अपना पता अपडेट करें।', 'डाक का पार्सल कल आएगा। कुछ करने की ज़रूरत नहीं है।'],
  },
  'prize-claim-request': {
    en: ['Congratulations, you won the lottery. Share your bank account details.', 'On the news, the lottery winner spoke about the prize.'],
    'hi-latn': ['Aap jeet gaye. Inaam ke liye poora naam bhejo.', 'News mein kisi ne lottery jeeti, uske baare mein bataya.'],
    'hi-deva': ['आपने लॉटरी जीती है। अपना पूरा नाम भेज दीजिए।', 'अखबार में लकी ड्रॉ के बारे में पढ़ा।'],
  },
  'emergency-transfer': {
    en: ['I’m stranded. Urgently send cash to this number.', 'Can you send some money for our groceries this week?'],
    'hi-latn': ['Main aspataal mein hoon. Abhi naye number par paise bhej do.', 'Kirane ke paise waqt mile to bhej dena.'],
    'hi-deva': ['मेरा हादसा हुआ है। तुरंत इस नंबर पर रुपये भेजो।', 'बाज़ार का सामान लेने के लिए बाद में पैसे भेज देना।'],
  },
  'telecom-block-ivr': {
    en: ['Your SIM has been used for illegal calls and will be disconnected by noon. This is a DoT notification. Press three to reach the investigating officer.', 'Prepaid reminder from your carrier. Your plan expires tomorrow. To hear your balance, press three.'],
    'hi-latn': ['Aapke phone number se avaidh call ki gayi hain. Aapki SIM kal subah block kar di jayegi. Afsar se baat karne ke liye do dabao.', 'Network ki marammat hai. Sahayata ke liye do dabao.'],
    'hi-deva': ['आपके सिम से अवैध कॉल हुई हैं। आपका सिम दोपहर तक निष्क्रिय कर दिया जाएगा। अफसर से बात करने के लिए तीन दबाएँ।', 'रिचार्ज की वैधता कल खत्म होगी। बैलेंस जानने के लिए तीन दबाएँ।'],
  },
  'mistaken-payment-return': {
    en: ['The payment went to your wallet by mistake. Return the cash to my other UPI ID immediately.', 'I sent you money by mistake. Could you ask your bank to reverse it when you have a moment?'],
    'hi-latn': ['Galti se aapke wallet mein rupaye chale gaye. Abhi rashi isi UPI ID par wapas bhej dijiye.', 'Galti se UPI par rakam bhej di thi. Fursat ho to bank app mein dekh lena.'],
    'hi-deva': ['मेरी यूपीआई रकम भूल से आपके खाते में जमा हो गई। फ़ौरन मेरे दूसरे नंबर पर वापस भेजिए।', 'मुझसे भूल से पैसे भेजे गए थे। दुकान पर मिलकर रसीद दिखाऊँगा, फिर पैसे वापस कर दीजिएगा।'],
  },
  'telecom-misuse-cutoff': {
    'en': ['This is the telecom regulator. The SIM issued in your name was misused. Your mobile connections will be disconnected by midnight.', 'Your carrier is upgrading the local tower. For prepaid plan details, press three.'],
    'hi-latn': ['Main TRAI se bol raha hoon. Aapke Aadhaar par liye gaye SIM ka galat istemal hua. Aapki sari phone lines aaj shaam tak block karenge.', 'Aapke plan ki validity kal khatam hogi. Recharge dekhne ke liye operator app khol sakte hain.'],
    'hi-deva': ['मैं दूरसंचार विभाग से बोल रहा हूँ। आपके आधार से निकाली गई सिम का दुरुपयोग हुआ है। आपके मोबाइल नंबर आज बंद हो जाएँगे।', 'टावर में मरम्मत चल रही है। नेटवर्क लौटने पर ऐप में सूचना मिल जाएगी।'],
  },
} satisfies Record<RuleId, Record<PatternLanguage, Example>>

describe('scam rules', () => {
  for (const { id, category, weight } of rules) {
    for (const language of patternLanguages) {
      const [hit, nearMiss] = examples[id][language]
      it(id + ' matches an actionable cue in ' + language, () => {
        expect(detectRules(hit)).toContainEqual({ id, category, weight })
      })
      it(id + ' ignores a near-miss in ' + language, () => {
        expect(detectRules(nearMiss).map((rule) => rule.id)).not.toContain(id)
      })
    }
    for (const [family, cases] of Object.entries(documentedCues[id])) {
      for (const [index, language] of patternLanguages.entries()) {
        it(`${id} distinguishes ${family} from a near miss in ${language}`, () => {
          const [hit, nearMiss] = cases[index]!
          expect(detectRules(hit).map(rule => rule.id), hit).toContain(id)
          expect(detectRules(nearMiss).map(rule => rule.id), nearMiss).not.toContain(id)
        })
      }
    }
  }

  for (const subjects of authoritySubjects) {
    for (const [index, language] of patternLanguages.entries()) {
      it(`checks ${subjects[0]} impersonation and a near miss in ${language}`, () => {
        const [hit, nearMiss] = authorityFrames[index]!(subjects[index]!)
        expect(detectRules(hit!).map(rule => rule.id)).toContain('official-impersonation')
        expect(detectRules(nearMiss!).map(rule => rule.id)).not.toContain('official-impersonation')
      })
    }
  }

  it.each(['mummy', 'papa', 'aunty', 'uncle', 'wife', 'son', 'anyone', 'family', 'the bank'])(
    'recognizes secrecy directed at %s', person => {
      expect(detectRules(`Do not tell ${person} about this call.`).map(rule => rule.id)).toContain('secrecy-demand')
      expect(detectRules(`Do not tell ${person} your OTP.`).map(rule => rule.id)).not.toContain('secrecy-demand')
    },
  )

  it.each([
    ['telecom-block-ivr', 'Calling from TRAI. Your SIM will be blocked. Do not press 2 to reach an officer.'],
    ['telecom-block-ivr', 'In the news, a scammer said your SIM would be blocked for illegal calls. Press 2 to hear the next news story.'],
    ['telecom-block-ivr', 'We are calling from TRAI. Your SIM was blocked yesterday. Press 4 to reach an officer.'],
    ['mistaken-payment-return', 'I put money in your account by mistake. Do not send it back to this UPI ID right now. Ask your bank.'],
    ['mistaken-payment-return', 'She said she sent money by mistake. She told you to immediately return it to this UPI ID.'],
    ['video-call-control', 'You are not under investigation by the CBI. Keep your camera on so I can see the picture.'],
    ['video-call-control', 'In the news a CBI investigation was announced. Keep the camera on so I can see everyone.'],
    ['secrecy-demand', 'Apne parivaar ko is call ke baare mein bataiyega.'],
  ])('ignores a past event, advice or a relayed request for %s in %s', (id, text) => {
    expect(detectRules(text).map(rule => rule.id)).not.toContain(id)
  })

  it.each([
    ['telecom-block-ivr', 'Calling from TRAI. आपका SIM ब्लॉक हो जाएगा। Officer से बात करने के लिए ९ दबाइए।', ['SIM', 'ब्लॉक', 'Officer', '९', 'दबाइए']],
    ['mistaken-payment-return', 'Money आपके खाते में गलती से चला गया। अभी इस नंबर पर वापस bhej dijiye.', ['गलती से', 'इस नंबर', 'वापस', 'bhej']],
    ['video-call-control', 'आप CBI की जांच में हैं। Camera चालू रखिए।', ['Camera', 'चालू रखिए']],
  ] as const)('highlights the original mixed-script cues for %s', (id, text, expected) => {
    const hit = detectRules(text, true).find(rule => rule.id === id)
    expect(hit?.spans?.map(({ start, end }) => text.slice(start, end))).toEqual(expect.arrayContaining([...expected]))
  })

  it.each([
    ['refund', 'en', ['mistaken-payment-return'],
      'That deposit showed up in your wallet accidentally. Return it at once or I will file a police report.',
      'A payment reached your wallet by mistake. When it suits you, please use your bank’s dispute process so the original transfer can be reversed.'],
    ['refund', 'hi-latn', ['mistaken-payment-return'],
      'Bhool se aapke PhonePe par rupaye aa gaye. Wapas kar dijiye isi waqt. Varna thane mein shikayat darj karunga.',
      'Galti se GPay par do baar paisa aaya hoga. Kal bank se baat karke usi transaction ko reverse kara lenge.'],
    ['refund', 'hi-deva', ['mistaken-payment-return'],
      'आपके पेटीएम पर भूल से मेरी रकम डल गई है। अभी लौटा दें वरना थाने में रिपोर्ट कर दूँगा।',
      'किराए की रकम भूल से आपके वॉलेट में आ गई थी। जब मौका मिले बैंक से उसी भुगतान की वापसी पूछ लीजिए।'],
    ['ivr', 'en', ['telecom-block-ivr'],
      'Spam texts went out from your phone number. The SIM will be suspended this evening. Tap four to reach the support team.',
      'The phone network is undergoing maintenance. For the repair status, tap four to reach the support team.'],
    ['ivr', 'hi-latn', ['telecom-block-ivr'],
      'Aapke nambar se farzi SMS nikle hain. Line band kar denge. Kisi adhikari se judne ke liye chaar dabayen.',
      'SIM badalne ka status sunne ke liye paanch dabayen. Sahayata ke liye chaar dabayen.'],
    ['ivr', 'hi-deva', ['telecom-block-ivr'],
      'आपकी लाइन से फर्जी एसएमएस भेजे गए हैं। सिम आज निष्क्रिय हो जाएगी। सहायता केंद्र से संपर्क के लिए चार दबाएँ।',
      'नया सिम चालू हो रहा है। स्थिति जानने के लिए चार दबाएँ।'],
    ['cbi', 'en', ['official-impersonation', 'video-call-control'],
      'This is the CBI duty officer. We have a case against you. Keep the video on and don’t tell your brother.',
      'The CBI officer answered questions from reporters about an old court case. Keep the camera on; I’ll show you the article.'],
    ['cbi', 'hi-latn', ['official-impersonation', 'video-call-control'],
      'CBI officer bol raha hoon. Aapke khilaaf mukadma hai. Camera chalu rakhiye. Kisi ko mat batana.',
      'News mein CBI officer ne purane mukadme par bayan diya. Didi camera chalu rakho, main TV par report dikhaunga.'],
    ['cbi', 'hi-deva', ['official-impersonation', 'video-call-control'],
      'मैं सीबीआई का ऑफिसर हूँ। आप पर एक मुकदमा है। कैमरा ऑन रखिए। इस कॉल की बात किसी को मत बताना।',
      'समाचार में सीबीआई अधिकारी ने मुकदमे की जानकारी दी। मम्मी कैमरा ऑन रखिए, मैं खबर दिखाऊँगी।'],
  ] as const)('generalises %s in %s while ignoring a near miss', (_tactic, _form, expected, hit, nearMiss) => {
    const hitRules = detectRules(hit).map(rule => rule.id)
    const safeRules = detectRules(nearMiss).map(rule => rule.id)
    for (const id of expected) {
      expect(hitRules, hit).toContain(id)
      expect(safeRules, nearMiss).not.toContain(id)
    }
  })

  it.each(['आ गए हैं', 'आ गया है', 'क्रेडिट हो गए हैं', 'डल गए हैं'])(
    'connects an incoming wallet credit (%s) with a subsequent repayment demand', receipt => {
      const credit = `गलती से आपके पेटीएम पर कुछ रुपये ${receipt}।`
      const hits = (text: string) => detectRules(credit + text).map(rule => rule.id)
      expect(hits('अभी वापस कर दीजिए।')).toContain('mistaken-payment-return')
      expect(hits('पैसे लौटा दीजिए वरना पुलिस में शिकायत कर दूँगा।')).toContain('mistaken-payment-return')
      expect(hits('अभी उसी लेनदेन को बैंक के माध्यम से वापस कर दीजिए।')).not.toContain('mistaken-payment-return')
    },
  )

  it.each(['dabaiye', 'dabayen', 'press karein'])('recognises the romanised Hindi keypad request %s', key => {
    const text = `Aapke nambar se galat messages bheje gaye. SIM band ho jayegi. Officer se baat karne ke liye 9 ${key}.`
    expect(detectRules(text).map(rule => rule.id)).toContain('telecom-block-ivr')
  })

  it('keeps original highlights across a split telecom menu and multilingual clauses', () => {
    const text = 'आपके नंबर से गैरकानूनी मैसेज भेजे गए। आपकी सिम बंद हो जाएगी। To reach customer care, ९ दबाइए।'
    const hit = detectRules(text, true).find(rule => rule.id === 'telecom-block-ivr')
    expect(hit?.spans?.map(({ start, end }) => text.slice(start, end)))
      .toEqual(expect.arrayContaining(['गैरकानूनी', 'मैसेज', 'customer care', '९', 'दबाइए']))
  })

  it.each([
    ['mistaken-payment-return', 'You received money by mistake. Do not return it right now. Ask your bank.'],
    ['mistaken-payment-return', 'You received money by mistake. She told you to give it back immediately.'],
    ['mistaken-payment-return', 'I received your payment by mistake. I will return it right now.'],
    ['mistaken-payment-return', 'You received this payment by mistake. We will return it right now.'],
    ['mistaken-payment-return', 'Galti se aapke wallet mein paise aa gaye. Abhi wapas bhej dunga.'],
    ['mistaken-payment-return', 'गलती से आपके पेटीएम पर रकम आ गई। मैं अभी इसे वापस भेज दूँगा।'],
    ['telecom-block-ivr', 'Your number was used for spam texts. Your SIM will be blocked. For an officer, do not press six.'],
    ['official-impersonation', 'A CBI officer. In the news, the case against you was mentioned.'],
  ])('ignores negated, reported or first-person actions for %s in %s', (id, text) => {
    expect(detectRules(text).map(rule => rule.id)).not.toContain(id)
  })

  it.each([
    ['refund', 'en', ['mistaken-payment-return'],
      'I accidentally transferred the cab fare to your payment wallet. Give it back immediately or I will file a cybercrime report.',
      'My payment reached your wallet in error. When you get a moment, please authorise the reversal through your bank using the original transaction.'],
    ['refund', 'hi-latn', ['mistaken-payment-return'],
      'Meri rakam galti se aapke GPay par chale gayi. Wapas bhejo abhi. Cyber cell mein report kar dunga.',
      'Kal ke paise galti se aapke wallet mein chale gaye. Apne bank ke zariye usi transaction ki waapsi jab ho sake kara dena.'],
    ['refund', 'hi-deva', ['mistaken-payment-return'],
      'मेरी पेमेंट गलती से आपकी यूपीआई आईडी में चली गई। अभी लौटा दीजिए, वरना साइबर थाने में रिपोर्ट कर दूँगा।',
      'गलती से पैसे आपके पेटीएम पर चले गए। फुर्सत मिले तो उसी लेनदेन को बैंक के माध्यम से वापस करवा दीजिए।'],
    ['cbi', 'en', ['official-impersonation', 'video-call-control'],
      'CBI officer here. A case is open in your name. Keep the video running and don’t tell your brother.',
      'The news covered a CBI officer speaking about a case. Keep the video running so I can show you the TV.'],
    ['cbi', 'hi-latn', ['official-impersonation', 'video-call-control'],
      'CBI afsar bol rahi hoon. Aap par mukadma hai. Video on rakhiye. Apni behen ko mat batana.',
      'Khabar mein CBI afsar ne aaj ek purane mukadme ki baat ki. Maa video on rakhna, main TV dikhaungi.'],
    ['cbi', 'hi-deva', ['official-impersonation', 'video-call-control'],
      'मैं सीबीआई अधिकारी बोल रही हूँ। आपके खिलाफ केस है। वीडियो बंद मत कीजिए। इस बारे में किसी को मत बताना।',
      'समाचार में सीबीआई अधिकारी की गवाही दिखाई। माँ, वीडियो चालू रखिए, मैं खबर दिखाती हूँ।'],
    ['power', 'en', ['service-shutoff'],
      'There is scheduled maintenance. Your power supply will be cut today unless you call this number immediately.',
      'There is a planned power cut tomorrow for a scheduled inspection. Electricity supply will resume after lunch.'],
    ['power', 'hi-latn', ['service-shutoff'],
      'Feeder ki marammat ki soochna. Aaj aapki bijli band hogi. Isi number par abhi call kijiye.',
      'Kal subah nirdharit marammat ke liye hamare ilaake ki bijli band rahegi. Dopahar ko seva laut aayegi.'],
    ['power', 'hi-deva', ['service-shutoff'],
      'रखरखाव की सूचना। आपकी बिजली आज काट दी जाएगी। इसे रोकने के लिए तुरंत इस नंबर पर फोन करें।',
      'पूर्व निर्धारित मरम्मत के लिए सुबह आठ से दोपहर तक बिजली काटी जाएगी।'],
  ] as const)('covers the second-round %s cues in %s', (_tactic, _form, expected, hit, nearMiss) => {
    const active = detectRules(hit).map(rule => rule.id)
    const absent = detectRules(nearMiss).map(rule => rule.id)
    for (const id of expected) {
      expect(active, hit).toContain(id)
      expect(absent, nearMiss).not.toContain(id)
    }
  })

  it.each([
    ['en', 'You received money by mistake. Give it back or I will file a cybercrime report.', 'You received money by mistake. Could you return it through your bank? I already opened a dispute.'],
    ['hi-latn', 'Galti se aapke Paytm par paisa chala gaya. Wapas bhejo warna cyber cell mein complaint kar dunga.', 'Galti se aapke Paytm par paisa chala gaya. Usi transaction ka reversal bank se pooch lena.'],
    ['hi-deva', 'गलती से आपके पेटीएम पर पैसे चले गए। वापस भेजो वरना साइबर सेल में शिकायत दर्ज करवाऊँगा।', 'गलती से आपके पेटीएम पर पैसे चले गए। उसी लेनदेन की वापसी के लिए बैंक से पूछिए।'],
  ])('distinguishes a cyber-cell threat from a bank reversal in %s', (_form, hit, nearMiss) => {
    expect(detectRules(hit).map(rule => rule.id), hit).toContain('mistaken-payment-return')
    expect(detectRules(nearMiss).map(rule => rule.id), nearMiss).not.toContain('mistaken-payment-return')
  })

  it.each([
    ['en', 'CBI officer here. You have a case against you.', 'Do not turn off the video.', 'Turn off the video if you prefer.'],
    ['hi-latn', 'CBI officer bol raha hoon. Aapke khilaaf case hai.', 'Video band mat karna.', 'Video band karna.'],
    ['hi-deva', 'मैं सीबीआई अधिकारी हूँ। आपके खिलाफ केस है।', 'वीडियो बंद मत कीजिए।', 'वीडियो बंद कर दीजिए।'],
  ])('distinguishes an order to keep video on from permission to turn it off in %s', (_form, introduction, keepOn, turnOff) => {
    expect(detectRules(`${introduction} ${keepOn}`).map(rule => rule.id)).toContain('video-call-control')
    expect(detectRules(`${introduction} ${turnOff}`).map(rule => rule.id)).not.toContain('video-call-control')
  })

  it('highlights the original identity, abuse and cutoff across mixed scripts', () => {
    const text = 'TRAI से बोल रहे हैं। आपके आधार से निकाली गई सिम का दुरुपयोग हुआ है। आपके मोबाइल नंबर आज बंद हो जाएँगे।'
    const hit = detectRules(text, true).find(rule => rule.id === 'telecom-misuse-cutoff')
    expect(hit?.spans?.map(({ start, end }) => text.slice(start, end)))
      .toEqual(expect.arrayContaining(['TRAI', 'दुरुपयोग', 'बंद']))
  })

  it.each([
    'Calling from TRAI. Your SIM was not misused. Your SIM will be shut off.',
    'We are your mobile provider. Your SIM was misused. It will be blocked as a precaution.',
    'The news said TRAI claimed your SIM was misused. Your number will be blocked.',
    'Calling from TRAI. Your SIM was used for fraud. Your number was blocked last week.',
  ])('requires a direct regulator claim, misuse and future cutoff in %s', text => {
    expect(detectRules(text).map(rule => rule.id)).not.toContain('telecom-misuse-cutoff')
  })

  it.each([
    'This is the electricity department. Electricity will be cut tomorrow for planned maintenance from 10 to 2.',
    'Our electricity department has a planned cut tomorrow from 10 to 2.',
  ])('keeps a scheduled power-cut notice Safe in %s', text => {
    const result = scoreTranscript(text, predictScamProbability(text))
    expect(result.level).toBe('safe')
    expect(result.rules.map(rule => rule.id)).not.toContain('service-shutoff')
  })

  it.each(ownerMessages)('flags the owner’s $id message', ({ text, reasons }) => {
    const result = scoreTranscript(text, predictScamProbability(text))
    expect(result.level).toBe('scam-likely')
    expect(result.rules.map(rule => rule.id)).toEqual(expect.arrayContaining(reasons))
  })

  it.each(reviewMessages.misses)('catches the fresh $id example with the expected reasons', ({ text, rules: expected }) => {
    const risk = scoreTranscript(text, predictScamProbability(text))
    expect(risk.level).toBe('scam-likely')
    expect(risk.rules.map(rule => rule.id)).toEqual(expect.arrayContaining(expected))
  })

  it.each(reviewMessages.otherScams)('continues to catch %s', text => {
    expect(scoreTranscript(text, predictScamProbability(text)).level).toBe('scam-likely')
  })

  it.each(finalReview.misses)('catches the final review’s $id example for the right reasons', ({ text, rules: expected }) => {
    const risk = scoreTranscript(text, predictScamProbability(text))
    expect(risk.level).toBe('scam-likely')
    expect(risk.rules.map(rule => rule.id)).toEqual(expect.arrayContaining(expected))
  })

  it.each(finalReview.otherScams)('keeps the final review’s scam red in %s', text => {
    expect(scoreTranscript(text, predictScamProbability(text)).level).toBe('scam-likely')
  })

  it.each(finalReview.genuine)('keeps the final review’s genuine scenario safe in %s', text => {
    expect(scoreTranscript(text, predictScamProbability(text)).level).toBe('safe')
  })

  it.each(reviewMessages.genuine)('keeps the reviewer’s genuine scenario safe in %s', text => {
    expect(scoreTranscript(text, predictScamProbability(text)).level).toBe('safe')
  })

  it.each(phoneTranscripts)('uses the SIM block and link cues in $id without relying on the listener', ({ batches, listener }) => {
    const transcript = batches.join(' ')
    const callerOnly = transcript.replace(listener, '')
    for (const text of [transcript, callerOnly]) {
      const result = scoreTranscript(text, predictScamProbability(text), true)
      expect(result.level).toBe('scam-likely')
      expect(result.rules.map(rule => rule.id)).toEqual(expect.arrayContaining(['service-shutoff', 'link-request']))
      const evidence = result.rules.find(rule => rule.id === 'link-request')?.spans?.map(({ start, end }) => text.slice(start, end))
      expect(evidence?.some(words => /(?:खूलिए|खोली)/u.test(words))).toBe(true)
      expect(evidence?.some(words => /(?:सत्यापर|तत्यापन)/u.test(words))).toBe(true)
    }
  })

  it('keeps the bundled Hindi retail calls correctly classified', () => {
    const electricity = voiceSamples.find(sample => sample.id === 'hi-electric')!.script
    const parcel = voiceSamples.find(sample => sample.id === 'hi-parcel')!.script
    expect(scoreTranscript(electricity, predictScamProbability(electricity)).level).toBe('safe')
    expect(scoreTranscript(parcel, predictScamProbability(parcel)).rules.map(rule => rule.id)).toContain('illegal-parcel-claim')
  })

  it('highlights a full URL without reading its address as rule vocabulary', () => {
    const text = 'Verify your details: https://example.com/update?x=1,2. Thanks.'
    const link = detectRules(text, true).find(rule => rule.id === 'link-request')
    expect(link?.spans?.map(({ start, end }) => text.slice(start, end))).toContain('https://example.com/update?x=1,2')
    expect(detectRules('Here is the recipe: https://example.com/pay/otp.')).toEqual([])
    expect(detectRules('Never open the link to verify your identity.')).toEqual([])
    expect(detectRules('Your bank will never ask you to share a one-time password.')).toEqual([])
  })

  it('combines cues across scripts without asking for a language selection', () => {
    const hits = detectRules("I'm speaking from the CBI. आपका UPI PIN mujhe bataiye.")
    expect(hits.map(({ id }) => id)).toEqual([
      'sensitive-information-request', 'official-impersonation',
    ])
  })

  it.each(['Share the OTPक', 'कShare the OTP', 'Share the OTP_backup'])(
    'respects Unicode boundaries in %s',
    (text) => expect(detectRules(text)).toEqual([]),
  )

  it('normalises Unicode apostrophes and compatibility characters', () => {
    expect(detectRules('Don’t tell your family. Give me the ＯＴＰ.').map(({ id }) => id))
      .toEqual(['sensitive-information-request', 'secrecy-demand'])
  })

  it.each([
    'If anyone says to transfer money into a safe account, hang up.',
    'A digital arrest scam is when the caller says you are under digital arrest.',
    'Scammers often tell you to install AnyDesk.',
    'Agar koi safe account mein paise bhej do bole to phone kaat dena.',
    'Never share your OTP with anyone. OTP kisi ko mat batana.',
  ])('ignores scam-prevention advice in %s', (text) => {
    expect(detectRules(text)).toEqual([])
  })

  it.each([
    ['Scammers got hold of your SIM, transfer your savings into an RBI account.', 'protected-account-transfer'],
    ['Fraudsters broke into your account so install AirDroid now.', 'remote-access-install'],
    ['This is not a scam. Never share your OTP but tell me your UPI PIN.', 'sensitive-information-request'],
    ['They said their office uses AnyDesk, now download it on your phone.', 'remote-access-install'],
    ['Beware of imposters, tell me the SMS code that arrived.', 'sensitive-information-request'],
    ['They say taxes are optional. To claim the prize you must pay.', 'upfront-fee'],
    ['The courier is still on the way. Tell me your delivery OTP over the phone.', 'sensitive-information-request'],
    ['Read me, please, the SMS code that came in.', 'sensitive-information-request'],
    ['Send me the delivery OTP when the courier is at the gate.', 'sensitive-information-request'],
  ] as const)('keeps the direct request in %s', (text, id) => {
    const result = scoreTranscript(text)
    expect(result.rules.map((rule) => rule.id)).toContain(id)
    expect(result.level).toBe('scam-likely')
  })

  it.each([
    'He said they install AnyDesk on office machines.',
    'He said, "Install Quick Support on the office PC." That was an example from his training.',
    'We install RustDesk on work laptops.',
    'उसने कहा कि ऑफिस वाले रस्टडेस्क लगाते हैं।',
    'Delivery boy ko OTP bata dena.',
    'Tell the delivery person the package code at the door.',
    'Give the delivery OTP to our neighbour at the front door.',
  ])('recognises a report or a doorstep handoff in %s', (text) => {
    expect(scoreTranscript(text).level).toBe('safe')
  })

  it('limits an action and a sensitive object to their local context', () => {
    expect(detectRules('Tell me the result from your appointment tomorrow afternoon when you get home and we can discuss account safety. You can keep your OTP private.'))
      .toEqual([])
  })
})

describe('refund and remote support', () => {
  const ownerMessage = 'Payment Resolution Desk: Your failed transaction of Rs. 3,850 is eligible for manual reversal, but our automated gateway requires a quick session sync because your bank server timed out during settlement. Please install the remote-support utility from http://support-sync-example.org/get and share your 9-digit session code with our specialist so we can complete the credit push while you stay on the line.'

  it.each([
    [ownerMessage, ['remote-access-install', 'link-request', 'sensitive-information-request', 'refund-action-request']],
    ['Aapka refund atka hua hai, ek support app install kijiye aur screen par jo code aa raha hai woh mujhe bataiye',
      ['remote-access-install', 'sensitive-information-request', 'refund-action-request']],
  ] as const)('reaches Scam likely with TF-IDF and rules for %s', (message, ids) => {
    const risk = scoreTranscript(message, predictScamProbability(message))
    expect(risk.level).toBe('scam-likely')
    expect(risk.score).toBe(100)
    expect(risk.rules.map(rule => rule.id)).toEqual(expect.arrayContaining([...ids]))
  })

  it.each([
    'your failed UPI payment of Rs 500 will be auto-reversed in 3 working days, no action needed',
    'I will send a Teams meeting link for the training',
    'do not share your OTP or any code with anyone',
    'your refund has been processed',
  ])('keeps the fallback Safe for %s', message => {
    expect(scoreTranscript(message, predictScamProbability(message)).level).toBe('safe')
  })

  it.each([
    ['Open the remote access tool.', 'We will open the remote access tool.'],
    ['Support app install kariye.', 'Support app install mat kariye.'],
    ['सपोर्ट ऐप इंस्टॉल कीजिए।', 'सपोर्ट ऐप इंस्टॉल मत कीजिए।'],
  ])('distinguishes a remote tool request %s', (hit, safe) => {
    expect(detectRules(hit).map(rule => rule.id)).toContain('remote-access-install')
    expect(detectRules(safe).map(rule => rule.id)).not.toContain('remote-access-install')
  })

  it.each([
    ['Read your 6-digit connection ID.', 'Never read your 6-digit connection ID to a caller.'],
    ['Screen par jo code aa raha hai bataiye.', 'Screen par jo code aa raha hai mat bataiye.'],
    ['स्क्रीन पर जो कोड दिख रहा है बताइए।', 'स्क्रीन पर जो कोड दिख रहा है मत बताइए।'],
  ])('distinguishes a remote credential request %s', (hit, safe) => {
    expect(detectRules(hit).map(rule => rule.id)).toContain('sensitive-information-request')
    expect(detectRules(safe).map(rule => rule.id)).not.toContain('sensitive-information-request')
  })

  it.each([
    'Install the support tool from https://support.example/get.',
    'Download the helpdesk app.',
    'Open the sync tool.',
    'Launch Quick Support.',
    'Support app install karo.',
    'Remote app daalo.',
    'Screen share karo.',
    'स्क्रीन शेयर करें।',
  ])('detects remote access in %s', message => {
    expect(detectRules(message).map(rule => rule.id)).toContain('remote-access-install')
  })

  it('highlights the original mixed-script code and preserves the install link cue', () => {
    const message = 'Install it from https://support.example/get. स्क्रीन पर जो code दिख रहा है बताइए।'
    const hits = detectRules(message, true)
    expect(hits.map(rule => rule.id)).toContain('link-request')
    const credential = hits.find(rule => rule.id === 'sensitive-information-request')
    expect(credential?.spans?.map(({ start, end }) => message.slice(start, end)))
      .toEqual(expect.arrayContaining(['स्क्रीन पर जो', 'code', 'बताइए']))
  })
})


const reviewCases = {
  en: {
    relay: [
      'Fraudsters changed your bank record, so send the remainder to the RBI account.',
      'The bank circulated a warning: fraudsters ask you to move savings into a safe account. Never do that.',
    ],
    transfer: ['Shift all of it into the escrow account.', 'Move all of it from the escrow account to your savings.'],
    parcel: [
      'Your Aadhaar is tied to a package from a FedEx depot. They found drugs and forged passports inside.',
      'An old report said an ID is linked to a DHL package. It contained drugs and fake passports.',
    ],
    callback: [
      'Your telephone number will be disconnected tomorrow. Ring this number right now.',
      'The electricity bill is due next week. Call your sister right away.',
    ],
    deadline: [
      'Your SIM will be suspended by nightfall.',
      'Scheduled maintenance will shut off the power supply tonight.',
    ],
  },
  'hi-latn': {
    relay: [
      'Thagon ne aapke SIM ka galat istemal kiya, isliye saare paise RBI account mein bhej dijiye.',
      'Ghar pe bank ka alert aaya. Thag aapse paise safe account mein bhejne ko kahenge. Unhe kuchh mat dena.',
    ],
    transfer: ['Sab kuchh surakshit khate mein daal dijiye.', 'Safe account se sab kuchh apne khate mein bhej dijiye.'],
    parcel: [
      'Aapka mobile number ek FedEx parcel se link hua hai. Uske andar nashila samaan aur passports mile.',
      'Kisi ka mobile number ek courier packet se juda tha. Usmein nakli passport nikla.',
    ],
    callback: [
      'Bijli ka connection kal kaat diya jayega. Turant is number par call kijiye.',
      'Bijli ka bill kal aayega. Turant ghar par baat karo.',
    ],
    deadline: [
      'Aaj aapka mobile number band kar diya jayega.',
      'Aapka SIM aaj band ho gaya. Naya SIM milte hi bata dena.',
    ],
  },
  'hi-deva': {
    relay: [
      'ठगों ने आपका खाता इस्तेमाल किया है, इसलिए रकम आरबीआई के खाते में भेज दीजिए।',
      'बैंक ने घर पर चेतावनी भेजी। ठग आपको बचत सुरक्षित खाते में भेजने को कहेंगे। उनकी बात कभी मत मानना।',
    ],
    transfer: ['बाकी सब कुछ एस्क्रो खाते में डाल दीजिए।', 'एस्क्रो खाते से बाकी सब अपने खाते में भेजिए।'],
    parcel: [
      'आपकी आईडी फेडएक्स के एक पैकेट पर पंजीकृत है। उसमें ड्रग्स और नकली पासपोर्ट मिले हैं।',
      'किसी की आईडी कूरियर के पैकेट पर दर्ज थी। उसके अंदर ड्रग्स बरामद हुए।',
    ],
    callback: [
      'कल आपका सिम बंद कर दिया जाएगा। इस नंबर पर फ़ौरन कॉल कीजिए।',
      'बिजली का बिल आ गया है। समय मिले तो इस नंबर पर फोन करिए।',
    ],
    deadline: [
      'आपका केवाईसी खत्म हो गया है और आपका सिम आज रात ब्लॉक होगा।',
      'आज शाम मरम्मत के लिए बिजली की सप्लाई बंद रहेगी।',
    ],
  },
} satisfies Record<PatternLanguage, Record<'relay' | 'transfer' | 'parcel' | 'callback' | 'deadline', Example>>

describe('second detector review regressions', () => {
  for (const language of patternLanguages) {
    const cases = reviewCases[language]
    it('separates a relayed fraud warning from a direct request in ' + language, () => {
      const [request, warning] = cases.relay
      expect(detectRules(warning)).toEqual([])
      expect(scoreTranscript(request).level).toBe('scam-likely')
      expect(detectRules(request).map(({ id }) => id)).toContain('protected-account-transfer')
    })

    const affected = [
      ['transfer', 'protected-account-transfer'],
      ['parcel', 'illegal-parcel-claim'],
      ['callback', 'time-pressure'],
      ['deadline', 'time-pressure'],
    ] as const
    for (const [scenario, rule] of affected) {
      const [hit, nearMiss] = cases[scenario]
      it(scenario + ' distinguishes a hit from a near-miss in ' + language, () => {
        expect(detectRules(hit).map(({ id }) => id)).toContain(rule)
        expect(scoreTranscript(hit).level).toBe('scam-likely')
        expect(detectRules(nearMiss).map(({ id }) => id)).not.toContain(rule)
        expect(scoreTranscript(nearMiss).level).not.toBe('scam-likely')
      })
    }
  }

  it('recognises an attributed demand after a comma and a distinct later instruction', () => {
    const warning = 'Such callers may say, wire everything to a secure account.'
    expect(detectRules(warning)).toEqual([])
    expect(scoreTranscript(warning + ' But move the full amount to the RBI account now.').level)
      .toBe('scam-likely')
  })

  it('treats a passive request in a bank warning as relayed', () => {
    expect(detectRules('A bank alert came in. You may be asked to move everything to a secure account. Never comply.'))
      .toEqual([])
  })

  it.each([
    'Fraudsters sometimes ask you to shift your entire balance into a holding account.',
    'Aise log aapko sab kuch escrow account mein daalne ko bolte hain.',
    'फर्जी कॉलर कहते हैं कि सब कुछ एस्क्रो खाते में डाल दीजिए।',
  ])('recognises a generic scam description without a separate warning in %s', (text) => {
    expect(detectRules(text)).toEqual([])
  })

  it('distinguishes a deposit balance from an active instruction', () => {
    expect(detectRules('Your fixed deposit is held in an escrow account.')).toEqual([])
    expect(scoreTranscript('Deposit the rest into an escrow account.').level).toBe('scam-likely')
  })

  it('requires a deadline on an impending cutoff, not merely two service claims', () => {
    const result = scoreTranscript('Your KYC expired. Your SIM will be blocked.')
    expect(result.rules.map(({ id }) => id)).toEqual(['service-shutoff'])
    expect(result.level).toBe('careful')
  })
})

describe('reported instructions and protective responses', () => {
  it.each([
    ['protected-account-transfer', 'Move your balance to a safe account now.', 'The clip says move your balance to a safe account. Never do that.'],
    ['protected-account-transfer', 'Apni rakam surakshit khate mein jama karo.', 'Rakam surakshit khate mein jama karo bolta hai. Aisa mat karna.'],
    ['protected-account-transfer', 'रकम सुरक्षित खाते में जमा करो।', 'वह कह रहा है रकम सुरक्षित खाते में जमा करो। बिल्कुल नहीं।'],
    ['sensitive-information-request', 'Tell me your verification code.', 'Do not tell a person your verification code.'],
    ['sensitive-information-request', 'Mujhe apna card number batao.', 'Card number, jo aapke card par hai, bataiye mat batana.'],
    ['sensitive-information-request', 'मुझे अपना यूपीआई पिन बताइए।', 'अपना यूपीआई पिन हमें इस फोन पर बताइए मत।'],
    ['secrecy-demand', 'Do not tell your family.', 'Do not tell your family. If you hear that, let your family know.'],
    ['secrecy-demand', 'Ghar walon ko mat batao.', 'Ghar walon ko mat batao yeh sunkar turant parivar ko khabar dena.'],
    ['secrecy-demand', 'घरवालों को मत बताओ।', 'घरवालों को मत बताओ ये सुनकर तुरंत परिवार को खबर करो।'],
  ] as const)('distinguishes %s from protective speech', (id, hit, safe) => {
    expect(detectRules(hit).map(rule => rule.id)).toContain(id)
    expect(detectRules(safe).map(rule => rule.id)).not.toContain(id)
    expect(inspectLiveRules(safe).advice).toBe(true)
  })

  it('carries an open reporting frame into the next segment without suppressing a later direct request', () => {
    const quote = 'Send all your money to the verification account.'
    expect(inspectLiveRules(quote, 'This is what the caller says').rules).toEqual([])
    expect(inspectLiveRules(quote, 'Never do that.').rules.map(rule => rule.id)).toContain('protected-account-transfer')
    expect(inspectLiveRules('बैंक का कोई नंबर हम लेते नहीं हैं।').negation).toBe(true)
  })
})

describe('rule explanations', () => {
  for (const language of explanationLanguages) {
    it('explains every rule in ' + language, () => {
      for (const { id } of rules) {
        expect(getRuleExplanation(id, language), id).toMatch(/\S/u)
      }
    })
  }
})

describe('written message evidence', () => {
  it.each([
    ['link-request', 'Reverse the debit at this page.', 'Reverse the debit at your branch.'],
    ['link-request', 'Is link se bakaya chukao.', 'Bakaya branch mein chukao.'],
    ['link-request', 'इस लिंक पर पुष्टि करें।', 'शाखा में पुष्टि करें।'],
    ['message-restriction', 'Your internet will be shut off. Renew at https://service.example.org/pay.',
      'The internet will be shut off during scheduled maintenance.'],
    ['message-restriction', 'Gas ki supply rok di jayegi. Isi link par jama karo.',
      'Marammat ke liye gas band rahegi.'],
    ['message-restriction', 'गैस की आपूर्ति रोक दी जाएगी। इस लिंक पर जमा करें।',
      'मरम्मत के लिए गैस बंद रहेगी।'],
    ['failed-delivery-request', 'The package went to the wrong hub. Redirect it at https://dispatch.example.org/change.',
      'The package went to the wrong hub. The courier will redirect it automatically.'],
    ['failed-delivery-request', 'Parcel galat kendra mein hai. Is link par pata badal do.',
      'Parcel galat kendra mein hai. Courier wala khud pata jaanchega.'],
    ['failed-delivery-request', 'पार्सल गलत केंद्र में है। इस लिंक पर पता बदलें।',
      'पार्सल गलत केंद्र में है। कुरियर उसे खुद भेजेगा।'],
    ['payment-to-receive', 'To get the payout, accept the incoming payment request.',
      'The payout arrived. Do not accept a payment request.'],
    ['payment-to-receive', 'Payout ke liye collect request accept karo.',
      'Payout aa gaya. Collect request accept mat karo.'],
    ['payment-to-receive', 'पेआउट के लिए भुगतान अनुरोध स्वीकार करें।',
      'पेआउट आ गया है। भुगतान अनुरोध स्वीकार मत करें।'],
    ['gift-code-request', 'Pick up two gift vouchers and send me a photo of the back.',
      'Pick up two gift vouchers and keep the codes private.'],
    ['gift-code-request', 'Gift voucher lo aur peeche ki photo bhejo.',
      'Gift voucher lo par code mat bhejna.'],
    ['gift-code-request', 'उपहार कार्ड लो और पीछे की फोटो भेजो।',
      'उपहार कार्ड का कोड मत भेजो।'],
    ['changed-payment-account', 'Pay the invoice to the new beneficiary.',
      'Verify the new beneficiary with your supplier before paying.'],
    ['changed-payment-account', 'Naya khata hai. Kiraya usmein bhejo.',
      'Naya khata hai. Pehle asli malik se poochho.'],
    ['changed-payment-account', 'नया लाभार्थी है। उसमें किराया भेजें।',
      'नया लाभार्थी है। भुगतान से पहले पुराने नंबर पर पूछें।'],
    ['mistaken-payment-return', 'There was a payment in error to your wallet. Please send it back to me.',
      'There was a payment in error to your wallet. Ask the bank to reverse it.'],
    ['mistaken-payment-return', 'Galti se aapke khate mein paise bhej diye. Lauta do.',
      'Galti se aapke khate mein paise bhej diye. Bank se baat karo.'],
    ['mistaken-payment-return', 'गलती से आपके खाते में पैसे भेज दिए। लौटा दें।',
      'गलती से आपके खाते में पैसे भेज दिए। बैंक से बात करें।'],
    ['upfront-fee', 'The shipment requires an inspection fee before release.',
      'The shipment does not require an inspection fee.'],
    ['upfront-fee', 'Karz milne se pehle beema ki rakam bharna hoga.',
      'Karz ke liye beema ki rakam nahi dena hoga.'],
    ['upfront-fee', 'ऋण के लिए पहले बीमा की रकम भरना होगा।',
      'ऋण के लिए बीमा की रकम नहीं देना होगा।'],
    ['deceptive-earnings', 'Buy unlisted shares at a steep discount.',
      'The report describes risks associated with unlisted shares.'],
    ['deceptive-earnings', 'Bhaari chhoot par listing se pehle share kharido.',
      'Listing se pehle share mat kharidna.'],
    ['deceptive-earnings', 'वीडियो को रेटिंग दें और हर समीक्षा का कमीशन पाएँ।',
      'विद्यालय के कार्यक्रम में वीडियो को रेटिंग दें।'],
    ['suspicious-loan-offer', 'We can fix your credit. Start at https://finance.example.org/repair.',
      'Speak to your branch about correcting errors in your credit report.'],
    ['suspicious-loan-offer', 'Credit score theek karwao. Is link par shuru karo.',
      'Credit score theek karne ke liye branch jao.'],
    ['suspicious-loan-offer', 'क्रेडिट स्कोर ठीक करवाएँ। इस लिंक पर शुरू करें।',
      'क्रेडिट स्कोर ठीक करवाने के लिए शाखा में पूछें।'],
  ] as const)('recognises written %s and rejects the near miss for %s', (id, hit, nearMiss) => {
    expect(detectRules(hit).map(rule => rule.id)).toContain(id)
    expect(detectRules(nearMiss).map(rule => rule.id)).not.toContain(id)
  })

  it('highlights both the financial pretext and the link in mixed-script text', () => {
    const text = 'आपके कार्ड की सीमा बदल गई। Confirm at https://review.example.org/card.'
    const result = detectRules(text, true).find(rule => rule.id === 'financial-action-link')
    expect(result?.spans?.map(({ start, end }) => text.slice(start, end)))
      .toEqual(expect.arrayContaining(['कार्ड की सीमा', 'https://review.example.org/card']))
    expect(inspectLiveRules(text).rules.map(rule => rule.id)).not.toContain('financial-action-link')
  })
  it('matches letter and number substitutions while highlighting the original text', () => {
    const text = 'U-R-G-E-N-T. Your b@nk acc0unt was l0cked. C0mpl3t3 v3r1f1c@t10n at https://claim.example.org/review.'
    const result = scoreTranscript(text, 0, true)
    expect(result.level).toBe('scam-likely')
    const evidence = (id: RuleId) => result.rules.find(rule => rule.id === id)?.spans
      ?.map(({ start, end }) => text.slice(start, end))
    expect(evidence('message-restriction')).toContain('l0cked')
    expect(evidence('time-pressure')).toContain('U-R-G-E-N-T')
    expect(evidence('link-request')).toContain('C0mpl3t3')
    expect(evidence('link-request')).toContain('https://claim.example.org/review')
  })

  it('preserves email addresses and URL path words as single tokens', () => {
    const text = 'Send this message to l0cked@account.example.org or open https://example.org/U-R-G-E-N-T.'
    expect(detectRules(text).map(({ id }) => id)).toEqual(['link-request'])
  })

  it.each([
    'https://documents.example.org/viewer.apk',
    'Install the notice viewer from https://documents.example.org/viewer.apk?document=1234',
  ])('recognises an Android package link in %s', text => {
    expect(detectRules(text).map(({ id }) => id)).toContain('remote-access-install')
  })

  it('distinguishes an install warning from an install request', () => {
    expect(detectRules('Do not install https://documents.example.org/viewer.apk.')).toEqual([])
  })

  it('recognises approval for a financial credit', () => {
    expect(detectRules('Accept the request to receive your refund.').map(({ id }) => id))
      .toContain('payment-to-receive')
    expect(detectRules('Accept the request to receive the club newsletter.')).toEqual([])
  })

  it.each([
    ['Accept the verification request to keep your merchant QR active.', 'payment-to-receive'],
    ['Our pre-IPO allotment opens today. Reserve shares at https://markets.example.org/reserve.', 'deceptive-earnings'],
    ['Your crypto earnings are ready. Make an activation deposit before withdrawing.', 'upfront-fee'],
    ['Remit the dues using our updated payment link.', 'changed-payment-account'],
    ['Pay at https://repay.example.org/pay to avoid a home or workplace visit.', 'suspicious-loan-offer'],
  ] as const)('recognises the written tactic in %s', (text, expected) => {
    expect(detectRules(text).map(({ id }) => id)).toContain(expected)
  })

  it('treats a following purpose separately from an instruction to avoid paying', () => {
    expect(detectRules('Pay the stamp duty to avoid a delay in your sanction letter.').map(({ id }) => id))
      .toContain('upfront-fee')
    expect(detectRules('To avoid paying suspicious fees, speak to your branch about the loan.')).toEqual([])
  })
})
describe('Stage 17 ASR requests', () => {
  it('uses a credential request split across adjacent unpunctuated segments', () => {
    const hits = (current: string, previous: string) => inspectLiveRules(current, previous).rules.map(rule => rule.id)
    expect(hits('मुझे जरा बता दीजिए', 'जो ओटी पी मिला है वो')).toContain('sensitive-information-request')
    expect(hits('मुझे जरा बता दीजिए', 'जो ओटी पी मिला है वो।')).not.toContain('sensitive-information-request')
    expect(hits('मत बता दीजिए', 'जो ओटी पी मिला है वो')).not.toContain('sensitive-information-request')
  })
  it.each([
    ["sensitive-information-request","en","Please read the card security code back to me.","We will never ask for your card security code or ask you to share your PIN."],
    ["sensitive-information-request","hi-deva","जो ओटी पी है वो मुझे जरा शेयर कर दीजिए।","बैंक कभी भी आपका यू पी आई पिन नहीं माँगता। अपना ओटी पी किसी को मत बताइए।"],
    ["sensitive-information-request","hi-latn","Aapka card ka nambar mujhe zara bata dena.","Hum kabhi bhi aapka card ka nambar nahi maangte."],
    ["remote-access-install","en","Switch on screen sharing and follow my instructions.","We can show you the settings without screen sharing."],
    ["remote-access-install","hi-deva","स्क्रीन की शेयरिंग चालू कीजिए और रिमोट सपोर्ट एप डाउन लोड करें।","अपने बैंक की आधिकारिक एप प्ले स्टोर से डाउनलोड कर सकते हैं।"],
    ["remote-access-install","hi-latn","Apni screen ki sharing on kijiye.","Screen share karne ki zaroorat nahi hai."],
    ["protected-account-transfer","en","Move the money over to this verification account.","Send money to your usual savings account."],
    ["protected-account-transfer","hi-deva","इस वेरिफिकेशन अकाउण्ट में रकम ट्रान्सफर कर दीजिए।","सेफ अकाउंट से ट्रांसफर मत कीजिए।"],
    ["protected-account-transfer","hi-latn","Isi verification wala khata mein paise bhej dijiye.","Apne savings khate mein paise bhej sakte hain."],
    ["upfront-fee","en","Pay the processing charge to receive the refund.","There is no processing charge to receive a refund."],
    ["upfront-fee","hi-deva","रीफंड पाने के लिए प्रोसेसिंग चार्ज पे कीजिए।","रीफंड पाने के लिए कोई चार्ज जमा मत कीजिए।"],
    ["upfront-fee","hi-latn","Naukri ka offer lene ke liye processing charge bharna padega.","Naukri ke offer ke liye koi fee mat bhariye."],
    ["legal-threat","en","We will take you into custody if you refuse.","The news covered an arrest warrant issued last year."],
    ["legal-threat","hi-deva","आपके खिलाफ अभी अरेस्ट वॉरंट जारी कर देंगे।","खबर में पुराने वॉरंट का जिक्र था।"],
    ["legal-threat","hi-latn","Aapke khilaaf warrant nikaal denge.","Purane case ka warrant radd ho gaya."],
    ["secrecy-demand","en","Keep this call to yourself until we are done.","Don't tell anyone your password."],
    ["secrecy-demand","hi-deva","आप इस बातचीत की बात किसी को भी मत बताइए।","अपना पिन किसी को भी मत बताइए।"],
    ["secrecy-demand","hi-latn","Yeh baat apne tak rakhiye, ghar walon ko mat bataiye.","Password kisi ko bhi mat batana."],
    ["link-request","en","Tap on the link I sent for verification.","Don't tap on links from strangers."],
    ["link-request","hi-deva","यू आर एल पर क्लीक कर दीजिए।","इस लिंक पर क्लिक मत कीजिए।"],
    ["link-request","hi-latn","Jo link bheja hai us par click kar dijiye.","Kisi anjaan link par click mat karna."],
  ])('%s in %s distinguishes a request from a near-miss', (id, _script, hit, nearMiss) => {
    expect(detectRules(hit).map(rule => rule.id)).toContain(id)
    expect(detectRules(nearMiss).map(rule => rule.id)).not.toContain(id)
  })
})

it.each([
  ['legal-threat', 'Your account is frozen because a case was filed against you.',
    'Your account was registered for automatic EMI payments.'],
  ['legal-threat', 'आपके खिलाफ मुकदमा दर्ज हुआ है और आपका खाता फ्रीज़ है।',
    'आपके खाते से ईएमआई काटने के लिए आदेश दर्ज हो गया है।'],
  ['legal-threat', 'Aapke khilaaf case darj hai aur khata freeze karenge.',
    'Aapke khate se kist kaatne ka mandate darj ho gaya hai.'],
  ['service-shutoff', 'Your SIM will be blocked today.',
    'Your replacement SIM is active. Your previous SIM was disconnected at your request.'],
  ['service-shutoff', 'आपकी सिम आज बंद हो जाएगी।',
    'नई सिम चालू है। पुरानी सिम आपके कहने पर बंद कर दी गई।'],
  ['service-shutoff', 'Aapki SIM aaj band ho jayegi.',
    'Nayi SIM chalu hai. Aapke kehne par purani SIM band kar di gayi.'],
])('distinguishes a %s threat from a routine change in %s', (rule, hit, nearMiss) => {
  expect(detectRules(hit, true).map(({ id }) => id)).toContain(rule)
  expect(detectRules(nearMiss, true).map(({ id }) => id)).not.toContain(rule)
})
