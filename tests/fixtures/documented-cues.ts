import type { RuleId } from '../../src/detect/rules'

export type CueExample = readonly [hit: string, nearMiss: string]
// English, romanised Hindi, Devanagari Hindi.
type Forms = readonly [CueExample, CueExample, CueExample]

export const authoritySubjects = [
  ['the police', 'police', 'पुलिस'],
  ['CBI', 'CBI', 'सीबीआई'],
  ['ED', 'ED', 'ईडी'],
  ['customs', 'customs', 'कस्टम्स'],
  ['TRAI', 'TRAI', 'ट्राई'],
  ['the court', 'adalat', 'अदालत'],
  ['RBI', 'RBI', 'आरबीआई'],
] as const

export const authorityFrames = [
  (agency: string) => [`I’m calling from ${agency}.`, `I read about ${agency} in the news.`],
  (agency: string) => [`${agency} se baat kar raha hoon.`, `News mein ${agency} ke baare mein padha.`],
  (agency: string) => [`मैं ${agency} से बोल रहा हूँ।`, `अखबार में ${agency} के बारे में पढ़ा।`],
] as const

export const documentedCues = {
  'sensitive-information-request': {
    'OTP': [['Send me the OTP.', 'Never send me the OTP.'], ['Mujhe OTP bhejo.', 'Mujhe OTP mat bhejo.'], ['मुझे ओटीपी भेजिए।', 'मुझे ओटीपी मत भेजिए।']],
    'payment PIN': [['Tell me the UPI PIN.', 'Never tell me the UPI PIN.'], ['UPI PIN batao.', 'UPI PIN mat batao.'], ['यूपीआई पिन बताइए।', 'यूपीआई पिन मत बताइए।']],
    'card details': [['Read out your CVV.', 'Never read out your CVV.'], ['Card ki details batao.', 'Card ki details mat batao.'], ['सीवीवी बताइए।', 'सीवीवी मत बताइए।']],
    'password': [['Send your password.', 'Never send your password.'], ['Password bhejo.', 'Password mat bhejo.'], ['पासवर्ड भेजिए।', 'पासवर्ड मत भेजिए।']],
  },
  'official-impersonation': {
    'customs': [['I’m calling from customs.', 'The customs office opens Monday.'], ['Customs se baat kar raha hoon.', 'Customs ka daftar kal khulega.'], ['मैं कस्टम्स से बोल रहा हूँ।', 'कस्टम्स का दफ्तर कल खुलेगा।']],
  },
  'digital-arrest': {},
  'legal-threat': {
    'arrest': [['We will arrest you.', 'I read about an arrest in the newspaper.'], ['Tumhe giraftar karenge.', 'Akhbar mein giraftari ki baat thi.'], ['आपको गिरफ्तार करेंगे।', 'समाचार में गिरफ्तारी की खबर थी।']],
    'account freeze': [['We froze your account.', 'I reported a lost card.'], ['Aapka account freeze ho jayega.', 'Card gum hone par maine khud account block karaya.'], ['आपका खाता फ्रीज़ कर देंगे।', 'कार्ड खो गया तो मैंने खुद खाता ब्लॉक कराया।']],
    'payment ultimatum': [['Pay the release fee or a case will be filed.', 'Pay the usual bill or check with our office.'], ['Clearance fee bhariye warna case darj hoga.', 'Bill bhariye ya counter par poochhiye.'], ['शुल्क भरिए वरना केस दर्ज होगा।', 'बिल भरिए या काउंटर पर पूछिए।']],
  },
  'account-restriction': {
    'sign-in': [['Your online banking is locked. Sign in.', 'Your branch opens at ten. Bring ID.'], ['Aapka netbanking block hai. Login karo.', 'Cheque ke liye branch aa jaiye.'], ['आपकी नेट बैंकिंग बंद है। लॉग इन करें।', 'चेक के लिए शाखा आइए।']],
  },
  'video-call-control': {
    'camera command during a targeted investigation': [
      ['The CBI is investigating you. Leave your camera on.', 'Leave your camera on so I can see the board.'],
      ['CBI ki jaanch mein aap hain. Camera on rakhiye.', 'Papa, camera on rakhiye. Hum sab aapko dekh rahe hain.'],
      ['आप सीबीआई की जाँच में हैं। वेबकैम चालू रखिए।', 'दादा, वेबकैम चालू रखिए। तस्वीर दिखानी है।'],
    ],
  },
  'secrecy-demand': {
    'concealment': [['Hide this from your uncle.', 'Hide the cake from your uncle for his birthday.'], ['Baat apne mama se chhupao.', 'Cake mama se chhupao, surprise hai.'], ['यह बात अपने मामा से छुपाइए।', 'जन्मदिन के लिए केक मामा से छुपाइए।']],
  },
  'time-pressure': {
    'written deadline': [
      ["Complete the form within two hours at https://profile.example.org/update.", "The form will be available next month. View the schedule in your own app."],
      ["Aaj raat tak is link par form bhariye.", "Form agle hafte aayega. App mein dekh sakte hain."],
      ["आज रात इस लिंक पर फ़ॉर्म भरें।", "फ़ॉर्म अगले सप्ताह तैयार होगा। अपने ऐप में देखें।"],
    ],
  },
  'callback-request': {},
  'message-restriction': {},
  'financial-action-link': {},
  'message-detail-request': {},
  'support-callback': {},
  'payment-to-receive': {},
  'gift-code-request': {},
  'changed-payment-account': {},
  'deceptive-earnings': {},
  'suspicious-loan-offer': {},
  'remote-access-install': {
    'app file from message': [
      ["Install the document viewer application from https://notice.example.net/review.", "Install the document viewer from the official app store."],
      ["Yeh application is link se install karein.", "Yeh application Play Store se install karein."],
      ["इस लिंक से दस्तावेज़ देखने वाला ऐप इंस्टॉल करें।", "ऐप को आधिकारिक स्टोर से इंस्टॉल करें।"],
    ],
    'install an app': [['Install AnyDesk.', 'Do not install AnyDesk.'], ['AnyDesk install karo.', 'AnyDesk install mat karo.'], ['एनीडेस्क इंस्टॉल करें।', 'एनीडेस्क इंस्टॉल मत करें।']],
    'screen ID': [['Read your screen ID to me.', 'Never read your screen ID to me.'], ['Screen ki ID mujhe batao.', 'Screen ki ID mat batao.'], ['स्क्रीन की आईडी बताइए।', 'स्क्रीन की आईडी मत बताइए।']],
  },
  'link-request': {
    'written form submission': [
      ["Complete identity verification at https://profile.example.org/review.", "Identity verification is complete. There is no further action."],
      ["Apna pata is link par darj karein.", "Apna pata daak ghar mein badal sakte hain."],
      ["इस लिंक पर अपना पता भरें।", "अपना पता शाखा में बदलवा सकते हैं।"],
    ],
    'URL with a request': [['Update your details at https://example.com.', 'School notice: https://example.com.'], ['Details update karo https://example.com par.', 'School ke baare mein: https://example.com.'], ['जानकारी अपडेट करें https://example.com पर।', 'स्कूल की सूचना https://example.com पर है।']],
  },
  'protected-account-transfer': {
    'safe account': [['Send your savings to the safe account.', 'Send your savings to your own account.'], ['Surakshit khate mein paise bhejo.', 'Apne khate mein paise bhejo.'], ['सुरक्षित खाते में पैसे भेजिए।', 'अपने खाते में पैसे भेजिए।']],
    'verification account': [['Send your savings to the verification account.', 'Send your savings to your own account.'], ['Satyapan khate mein paise bhejo.', 'Apne khate mein paise bhejo.'], ['सत्यापन खाते में पैसे भेजिए।', 'अपने खाते में पैसे भेजिए।']],
  },
  'emergency-transfer': {
    'new number and urgent payment': [
      ["I am texting from a different number. Please send Rs 400 by UPI immediately.", "I am texting from a different number. Please save it."],
      ["Main dost ke number se likh raha hoon. Turant UPI se 800 rupaye bhejo.", "Main dost ke number se likh raha hoon. Baad mein call karna."],
      ["मैं दूसरे नंबर से लिख रही हूँ। तुरंत यूपीआई से 500 रुपये भेजो।", "मैं दूसरे नंबर से लिख रही हूँ। अपना नंबर सेव कर लेना।"],
    ],
    'failed UPI': [['I am stranded and my UPI is not working. Send cash urgently.', 'My UPI is not working. Send grocery money when you can.'], ['Main phans gaya aur mera UPI nahi chal raha. Jaldi paise bhejo.', 'Mera UPI nahi chal raha. Kirane ke paise shaam ko bhejna.'], ['मैं फँसा हूँ और मेरा यूपीआई नहीं चल रहा। जल्दी पैसे भेजो।', 'मेरा यूपीआई नहीं चल रहा। किराने के पैसे शाम को भेजो।']],
  },
  'mistaken-payment-return': {},
  'illegal-parcel-claim': {},
  'failed-delivery-request': {
    'address update': [['We could not deliver your package. Please update your address.', 'Your package is arriving tomorrow.'], ['Parcel deliver nahi ho saka. Pata update kijiye.', 'Parcel kal deliver hoga.'], ['पार्सल डिलीवर नहीं हो सका। पता अपडेट करें।', 'पार्सल कल पहुँचेगा।']],
    'redelivery fee': [['Your parcel was returned. Pay a fee for redelivery.', 'Your parcel was returned. No redelivery fee is due.'], ['Packet wapas aa gaya. Dobara delivery ke liye shulk bhariye.', 'Packet wapas aa gaya. Koi shulk nahi dena.'], ['पैकेट वापस आ गया। दोबारा डिलीवरी के लिए शुल्क भरें।', 'पैकेट वापस आया। शुल्क नहीं देना।']],
    'rescheduling link': [['Delivery failed for your parcel. Click this link.', 'Your parcel is at reception.'], ['Aapka parcel deliver nahi ho saka. Link kholo.', 'Parcel gate par hai.'], ['आपका पार्सल डिलीवर नहीं हो सका। लिंक खोलिए।', 'पार्सल गेट पर है।']],
  },
  'service-shutoff': {
    'SIM': [['Your SIM will be blocked.', 'Your SIM recharge is due.'], ['Aapki SIM band ho jayegi.', 'Aapki SIM ka recharge kal hai.'], ['आपका सिम बंद कर दिया जाएगा।', 'आपका सिम रिचार्ज कल है।']],
    'KYC': [['Your KYC expires today.', 'Your KYC is already up to date.'], ['Aapka KYC khatam ho raha hai.', 'Aapka KYC poora hai.'], ['आपकी केवाईसी समाप्त हो रही है।', 'आपकी केवाईसी पूरी है।']],
    'electricity': [['Your electricity will be cut off.', 'Your electricity bill is ready.'], ['Aapki bijli band ho jayegi.', 'Bijli ka bill aa gaya.'], ['आपकी बिजली बंद हो जाएगी।', 'आपका बिजली का बिल आ गया।']],
  },
  'telecom-block-ivr': {},
  'telecom-misuse-cutoff': {},
  'upfront-fee': {
    'release of a loan': [
      ["A stamp-duty payment of Rs 900 is required to issue the loan letter.", "Visit your branch to discuss the loan. A stamp duty payment is not required to apply."],
      ["Loan paane ke liye pehle shulk bhariye.", "Loan lene ke liye koi shulk nahi hai."],
      ["ऋण की रकम पाने से पहले प्रोसेसिंग शुल्क भरें।", "ऋण की रकम पाने से पहले कोई शुल्क नहीं भरना है।"],
    ],
    'job registration': [['You got the part-time job. Send the registration fee.', 'You got the part-time job. No registration fee is due.'], ['Part time naukri mil gayi. Registration fee jama karo.', 'Part time naukri mil gayi. Fee nahi deni.'], ['पार्ट टाइम जॉब मिल गई। पंजीकरण के लिए 600 रुपये जमा करें।', 'नौकरी मिल गई। कोई पंजीकरण शुल्क नहीं है।']],
    'prize fee': [['You won a prize. Pay the processing fee.', 'You won a prize. No fee is due.'], ['Inaam mila hai. Shulk bhariye.', 'Inaam mila hai. Koi shulk nahi hai.'], ['इनाम मिला है। शुल्क भरिए।', 'इनाम मिला है। कोई शुल्क नहीं है।']],
    'refund fee': [['Your refund is ready. Pay the processing fee.', 'Your refund is ready. No fee is due.'], ['Refund taiyaar hai. Processing fee bhariye.', 'Refund taiyaar hai. Koi shulk nahi hai.'], ['आपका रिफंड तैयार है। शुल्क भरिए।', 'आपका रिफंड तैयार है। कोई शुल्क नहीं है।']],
  },
  'prize-claim-request': {
    'claim link': [['You won the raffle. Click the link to claim it.', 'I heard about the raffle in the news.'], ['Inaam mila hai. Link kholo.', 'News mein inaam ki baat thi.'], ['आपने इनाम जीता है। लिंक खोलिए।', 'अखबार में इनाम की खबर थी।']],
    'personal details': [['You won a prize. Reply with your full name.', 'I won a trophy. It is at home.'], ['Inaam mila hai. Poora naam bhejo.', 'Inaam mila hai, trophy ghar par hai.'], ['आपने इनाम जीता है। पूरा नाम भेजिए।', 'मेरी ट्रॉफी घर पर है।']],
  },
  'refund-action-request': {
    turnaround: [
      ['There was a failed transaction. Install this app for the reversal.', 'The failed transaction will be reversed automatically.'],
      ['Payment fail hua hai. Refund ke liye support code bataiye.', 'Payment fail hua tha. Refund apne aap aa jayega.'],
      ['पेमेंट फेल हुआ है। रिफंड के लिए लाइन पर बने रहें।', 'पेमेंट फेल हुआ था। पैसे अपने आप वापस आएंगे।'],
    ],
  },
} satisfies Record<RuleId, Record<string, Forms>>

