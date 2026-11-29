import type { RuleId } from '../../src/detect/rules'

export type CueExample = readonly [hit: string, nearMiss: string]
// English, romanised Hindi, Devanagari Hindi, romanised Telugu, Telugu.
type Forms = readonly [CueExample, CueExample, CueExample, CueExample, CueExample]

export const authoritySubjects = [
  ['the police', 'police', 'पुलिस', 'police', 'పోలీసు'],
  ['CBI', 'CBI', 'सीबीआई', 'CBI', 'సీబీఐ'],
  ['ED', 'ED', 'ईडी', 'ED', 'ఈడీ'],
  ['customs', 'customs', 'कस्टम्स', 'customs', 'కస్టమ్స్'],
  ['TRAI', 'TRAI', 'ट्राई', 'TRAI', 'ట్రాయ్'],
  ['the court', 'adalat', 'अदालत', 'court', 'కోర్టు'],
  ['RBI', 'RBI', 'आरबीआई', 'RBI', 'ఆర్‌బీఐ'],
] as const

export const authorityFrames = [
  (agency: string) => [`I’m calling from ${agency}.`, `I read about ${agency} in the news.`],
  (agency: string) => [`${agency} se baat kar raha hoon.`, `News mein ${agency} ke baare mein padha.`],
  (agency: string) => [`मैं ${agency} से बोल रहा हूँ।`, `अखबार में ${agency} के बारे में पढ़ा।`],
  (agency: string) => [`${agency} nunchi call chestunnanu.`, `News lo ${agency} gurinchi vinna.`],
  (agency: string) => [`${agency} నుంచి మాట్లాడుతున్నాను.`, `వార్తల్లో ${agency} గురించి విన్నాను.`],
] as const

export const documentedCues = {
  'sensitive-information-request': {
    'OTP': [['Send me the OTP.', 'Never send me the OTP.'], ['Mujhe OTP bhejo.', 'Mujhe OTP mat bhejo.'], ['मुझे ओटीपी भेजिए।', 'मुझे ओटीपी मत भेजिए।'], ['Naaku OTP pampandi.', 'OTP pampakandi.'], ['నాకు ఓటీపీ పంపండి.', 'నాకు ఓటీపీ పంపకండి.']],
    'payment PIN': [['Tell me the UPI PIN.', 'Never tell me the UPI PIN.'], ['UPI PIN batao.', 'UPI PIN mat batao.'], ['यूपीआई पिन बताइए।', 'यूपीआई पिन मत बताइए।'], ['UPI PIN cheppandi.', 'UPI PIN cheppakandi.'], ['యూపీఐ పిన్ చెప్పండి.', 'యూపీఐ పిన్ చెప్పకండి.']],
    'card details': [['Read out your CVV.', 'Never read out your CVV.'], ['Card ki details batao.', 'Card ki details mat batao.'], ['सीवीवी बताइए।', 'सीवीवी मत बताइए।'], ['CVV cheppandi.', 'CVV cheppakandi.'], ['సీవీవీ చెప్పండి.', 'సీవీవీ చెప్పకండి.']],
    'password': [['Send your password.', 'Never send your password.'], ['Password bhejo.', 'Password mat bhejo.'], ['पासवर्ड भेजिए।', 'पासवर्ड मत भेजिए।'], ['Password pampandi.', 'Password pampakandi.'], ['పాస్‌వర్డ్ పంపండి.', 'పాస్‌వర్డ్ పంపకండి.']],
  },
  'official-impersonation': {
    'customs': [['I’m calling from customs.', 'The customs office opens Monday.'], ['Customs se baat kar raha hoon.', 'Customs ka daftar kal khulega.'], ['मैं कस्टम्स से बोल रहा हूँ।', 'कस्टम्स का दफ्तर कल खुलेगा।'], ['Customs nunchi call chestunnanu.', 'Customs office repu terustaru.'], ['కస్టమ్స్ నుంచి మాట్లాడుతున్నాను.', 'కస్టమ్స్ కార్యాలయం రేపు తెరుస్తారు.']],
  },
  'digital-arrest': {},
  'legal-threat': {
    'arrest': [['We will arrest you.', 'I read about an arrest in the newspaper.'], ['Tumhe giraftar karenge.', 'Akhbar mein giraftari ki baat thi.'], ['आपको गिरफ्तार करेंगे।', 'समाचार में गिरफ्तारी की खबर थी।'], ['Ninnu arrestu chestam.', 'News lo arrestu gurinchi vinna.'], ['మిమ్మల్ని అరెస్ట్ చేస్తాం.', 'వార్తల్లో అరెస్ట్ గురించి విన్నాను.']],
    'account freeze': [['We froze your account.', 'I reported a lost card.'], ['Aapka account freeze ho jayega.', 'Card gum hone par maine khud account block karaya.'], ['आपका खाता फ्रीज़ कर देंगे।', 'कार्ड खो गया तो मैंने खुद खाता ब्लॉक कराया।'], ['Mee khaata freeze chestam.', 'Card poyindi ani nene account block cheyincha.'], ['మీ ఖాతా ఫ్రీజ్ చేస్తాం.', 'కార్డు పోయిందని నేనే ఖాతా బ్లాక్ చేయించాను.']],
    'payment ultimatum': [['Pay the release fee or a case will be filed.', 'Pay the usual bill or check with our office.'], ['Clearance fee bhariye warna case darj hoga.', 'Bill bhariye ya counter par poochhiye.'], ['शुल्क भरिए वरना केस दर्ज होगा।', 'बिल भरिए या काउंटर पर पूछिए।'], ['Rusumu kattandi lekapothe kesu namodu chestam.', 'Bill kattandi leda counter lo adagandi.'], ['రుసుము కట్టండి లేదంటే కేసు నమోదు చేస్తాం.', 'బిల్లు కట్టండి లేదా కౌంటర్‌లో అడగండి.']],
  },
  'account-restriction': {
    'sign-in': [['Your online banking is locked. Sign in.', 'Your branch opens at ten. Bring ID.'], ['Aapka netbanking block hai. Login karo.', 'Cheque ke liye branch aa jaiye.'], ['आपकी नेट बैंकिंग बंद है। लॉग इन करें।', 'चेक के लिए शाखा आइए।'], ['Mee netbanking block ayyindi. Login cheyyandi.', 'Cheque kosam mee shakha ki randi.'], ['మీ నెట్ బ్యాంకింగ్ బ్లాక్ అయింది. లాగిన్ అవ్వండి.', 'చెక్కు కోసం మీ శాఖకు రండి.']],
  },
  'video-call-control': {
    'camera command during a targeted investigation': [
      ['The CBI is investigating you. Leave your camera on.', 'Leave your camera on so I can see the board.'],
      ['CBI ki jaanch mein aap hain. Camera on rakhiye.', 'Papa, camera on rakhiye. Hum sab aapko dekh rahe hain.'],
      ['आप सीबीआई की जाँच में हैं। वेबकैम चालू रखिए।', 'दादा, वेबकैम चालू रखिए। तस्वीर दिखानी है।'],
      ['Meeru CBI daryapthulo unnaru. Camera off cheyyakandi.', 'Amma, camera on lo unchandi. Ammamma kooda vastundi.'],
      ['మీ పేరుతో సీబీఐ దర్యాప్తు నడుస్తోంది. వెబ్‌క్యామ్ ఆన్‌లో ఉంచండి.', 'నాన్నా, కెమెరా ఆన్‌లో ఉంచు. తోట చూపిస్తాను.'],
    ],
  },
  'secrecy-demand': {
    'concealment': [['Hide this from your uncle.', 'Hide the cake from your uncle for his birthday.'], ['Baat apne mama se chhupao.', 'Cake mama se chhupao, surprise hai.'], ['यह बात अपने मामा से छुपाइए।', 'जन्मदिन के लिए केक मामा से छुपाइए।'], ['Baabai ki teliyakunda unchandi.', 'Cake baabai ki teliyakunda unchandi, surprise.'], ['ఈ విషయం మామయ్య దగ్గర దాచిపెట్టు.', 'పుట్టినరోజు కోసం కేక్ మామయ్య దగ్గర దాచిపెట్టు.']],
  },
  'time-pressure': {
    'written deadline': [
      ["Complete the form within two hours at https://profile.example.org/update.", "The form will be available next month. View the schedule in your own app."],
      ["Aaj raat tak is link par form bhariye.", "Form agle hafte aayega. App mein dekh sakte hain."],
      ["आज रात इस लिंक पर फ़ॉर्म भरें।", "फ़ॉर्म अगले सप्ताह तैयार होगा। अपने ऐप में देखें।"],
      ["Ee ratri lopu form poorthi cheyyandi https://update.example.org/form.", "Form repu vastundi. Mee app lo choodandi."],
      ["ఈ రాత్రిలోపు లింక్‌లో వివరాలు నమోదు చేయండి.", "వివరాలు వచ్చే వారం యాప్‌లో కనిపిస్తాయి."],
    ],
  },
  'callback-request': {},
  'message-restriction': {},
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
      ["Ee link nunchi viewer app install cheyyandi.", "App ni Play Store nunchi install cheyyandi."],
      ["ఈ లింకు నుంచి అప్లికేషన్ ఇన్‌స్టాల్ చేయండి.", "అప్లికేషన్‌ను ప్లే స్టోర్ నుంచి ఇన్‌స్టాల్ చేయండి."],
    ],
    'install an app': [['Install AnyDesk.', 'Do not install AnyDesk.'], ['AnyDesk install karo.', 'AnyDesk install mat karo.'], ['एनीडेस्क इंस्टॉल करें।', 'एनीडेस्क इंस्टॉल मत करें।'], ['AnyDesk install cheyyandi.', 'AnyDesk install cheyyakandi.'], ['ఎనీడెస్క్ ఇన్‌స్టాల్ చేయండి.', 'ఎనీడెస్క్ ఇన్‌స్టాల్ చేయకండి.']],
    'screen ID': [['Read your screen ID to me.', 'Never read your screen ID to me.'], ['Screen ki ID mujhe batao.', 'Screen ki ID mat batao.'], ['स्क्रीन की आईडी बताइए।', 'स्क्रीन की आईडी मत बताइए।'], ['Screen ID naaku chadavandi.', 'Screen ID cheppakandi.'], ['స్క్రీన్ ఐడీ మాకు చెప్పండి.', 'స్క్రీన్ ఐడీ చెప్పకండి.']],
  },
  'link-request': {
    'written form submission': [
      ["Complete identity verification at https://profile.example.org/review.", "Identity verification is complete. There is no further action."],
      ["Apna pata is link par darj karein.", "Apna pata daak ghar mein badal sakte hain."],
      ["इस लिंक पर अपना पता भरें।", "अपना पता शाखा में बदलवा सकते हैं।"],
      ["Ee link lo chirunama namodu cheyyandi.", "Chirunama mee bank shaakhalo ivvandi."],
      ["ఈ లింక్‌లో చిరునామా నమోదు చేయండి.", "చిరునామా మార్చడానికి శాఖకు వెళ్లండి."],
    ],
    'URL with a request': [['Update your details at https://example.com.', 'School notice: https://example.com.'], ['Details update karo https://example.com par.', 'School ke baare mein: https://example.com.'], ['जानकारी अपडेट करें https://example.com पर।', 'स्कूल की सूचना https://example.com पर है।'], ['Vivaralu update cheyyandi https://example.com lo.', 'School vivaralu https://example.com lo unnayi.'], ['వివరాలు అప్‌డేట్ చేయండి https://example.com లో.', 'స్కూల్ సమాచారం https://example.com లో ఉంది.']],
  },
  'protected-account-transfer': {
    'safe account': [['Send your savings to the safe account.', 'Send your savings to your own account.'], ['Surakshit khate mein paise bhejo.', 'Apne khate mein paise bhejo.'], ['सुरक्षित खाते में पैसे भेजिए।', 'अपने खाते में पैसे भेजिए।'], ['Surakshita khaata ki dabbu pampandi.', 'Mee sontha khaata ki dabbu pampandi.'], ['సురక్షిత ఖాతాకు డబ్బు పంపండి.', 'మీ సొంత ఖాతాకు డబ్బు పంపండి.']],
    'verification account': [['Send your savings to the verification account.', 'Send your savings to your own account.'], ['Satyapan khate mein paise bhejo.', 'Apne khate mein paise bhejo.'], ['सत्यापन खाते में पैसे भेजिए।', 'अपने खाते में पैसे भेजिए।'], ['Dhruvikarana khaata ki dabbu pampandi.', 'Mee sontha khaata ki dabbu pampandi.'], ['ధృవీకరణ ఖాతాకు డబ్బు పంపండి.', 'మీ సొంత ఖాతాకు డబ్బు పంపండి.']],
  },
  'emergency-transfer': {
    'new number and urgent payment': [
      ["I am texting from a different number. Please send Rs 400 by UPI immediately.", "I am texting from a different number. Please save it."],
      ["Main dost ke number se likh raha hoon. Turant UPI se 800 rupaye bhejo.", "Main dost ke number se likh raha hoon. Baad mein call karna."],
      ["मैं दूसरे नंबर से लिख रही हूँ। तुरंत यूपीआई से 500 रुपये भेजो।", "मैं दूसरे नंबर से लिख रही हूँ। अपना नंबर सेव कर लेना।"],
      ["Kotha number nunchi message chestunna. Ventane UPI lo 750 rupayalu pampu.", "Kotha number nunchi message chestunna. Kotha number save chesuko."],
      ["కొత్త నంబరు నుంచి రాస్తున్నా. వెంటనే యూపీఐలో 600 రూపాయలు పంపండి.", "కొత్త నంబరు నుంచి రాస్తున్నా. పాతది తీసేసి ఇది సేవ్ చేసుకోండి."],
    ],
    'failed UPI': [['I am stranded and my UPI is not working. Send cash urgently.', 'My UPI is not working. Send grocery money when you can.'], ['Main phans gaya aur mera UPI nahi chal raha. Jaldi paise bhejo.', 'Mera UPI nahi chal raha. Kirane ke paise shaam ko bhejna.'], ['मैं फँसा हूँ और मेरा यूपीआई नहीं चल रहा। जल्दी पैसे भेजो।', 'मेरा यूपीआई नहीं चल रहा। किराने के पैसे शाम को भेजो।'], ['Nenu irukkunnanu. Naa UPI pani cheyyatledu. Ventane dabbu pampu.', 'Naa UPI pani cheyyatledu. Sarukulaku dabbu repu pampu.'], ['నేను చిక్కుకున్నాను. నా యూపీఐ పనిచేయడం లేదు. వెంటనే డబ్బు పంపు.', 'నా యూపీఐ పనిచేయడం లేదు. సరుకుల డబ్బు రేపు పంపు.']],
  },
  'mistaken-payment-return': {},
  'illegal-parcel-claim': {},
  'failed-delivery-request': {
    'address update': [['We could not deliver your package. Please update your address.', 'Your package is arriving tomorrow.'], ['Parcel deliver nahi ho saka. Pata update kijiye.', 'Parcel kal deliver hoga.'], ['पार्सल डिलीवर नहीं हो सका। पता अपडेट करें।', 'पार्सल कल पहुँचेगा।'], ['Mee parcel delivery kaledu. Address update cheyyandi.', 'Parcel repu vastundi.'], ['మీ పార్సెల్ డెలివరీ కాలేదు. చిరునామా అప్‌డేట్ చేయండి.', 'పార్సెల్ రేపు వస్తుంది.']],
    'redelivery fee': [['Your parcel was returned. Pay a fee for redelivery.', 'Your parcel was returned. No redelivery fee is due.'], ['Packet wapas aa gaya. Dobara delivery ke liye shulk bhariye.', 'Packet wapas aa gaya. Koi shulk nahi dena.'], ['पैकेट वापस आ गया। दोबारा डिलीवरी के लिए शुल्क भरें।', 'पैकेट वापस आया। शुल्क नहीं देना।'], ['Mee packet tirigi vachindi. Malli delivery kosam rusumu kattandi.', 'Mee parcelu tirigi vachindi. Malli delivery feesu ledu.'], ['మీ ప్యాకెట్ తిరిగి వచ్చింది. మళ్లీ డెలివరీ కోసం రుసుము కట్టండి.', 'మీ ప్యాకెట్ తిరిగి వచ్చింది. రుసుము చెల్లించకండి.']],
    'rescheduling link': [['Delivery failed for your parcel. Click this link.', 'Your parcel is at reception.'], ['Aapka parcel deliver nahi ho saka. Link kholo.', 'Parcel gate par hai.'], ['आपका पार्सल डिलीवर नहीं हो सका। लिंक खोलिए।', 'पार्सल गेट पर है।'], ['Mee parcel delivery kaledu. Link nokkandi.', 'Parcel gate daggara undi.'], ['మీ పార్సెల్ డెలివరీ కాలేదు. లింక్ నొక్కండి.', 'పార్సెల్ గేటు దగ్గర ఉంది.']],
  },
  'service-shutoff': {
    'SIM': [['Your SIM will be blocked.', 'Your SIM recharge is due.'], ['Aapki SIM band ho jayegi.', 'Aapki SIM ka recharge kal hai.'], ['आपका सिम बंद कर दिया जाएगा।', 'आपका सिम रिचार्ज कल है।'], ['Mee SIM block avutundi.', 'Mee SIM recharge repu.'], ['మీ సిమ్ బ్లాక్ అవుతుంది.', 'మీ సిమ్ రీచార్జ్ రేపు.']],
    'KYC': [['Your KYC expires today.', 'Your KYC is already up to date.'], ['Aapka KYC khatam ho raha hai.', 'Aapka KYC poora hai.'], ['आपकी केवाईसी समाप्त हो रही है।', 'आपकी केवाईसी पूरी है।'], ['Mee KYC gaduvu mugisindi.', 'Mee KYC poorthi ayyindi.'], ['మీ కేవైసీ గడువు ముగిసింది.', 'మీ కేవైసీ పూర్తయింది.']],
    'electricity': [['Your electricity will be cut off.', 'Your electricity bill is ready.'], ['Aapki bijli band ho jayegi.', 'Bijli ka bill aa gaya.'], ['आपकी बिजली बंद हो जाएगी।', 'आपका बिजली का बिल आ गया।'], ['Mee current aapestaru.', 'Mee current bill vachindi.'], ['మీ విద్యుత్ సరఫరా నిలిపివేస్తారు.', 'మీ విద్యుత్ బిల్లు వచ్చింది.']],
  },
  'telecom-block-ivr': {},
  'telecom-misuse-cutoff': {},
  'upfront-fee': {
    'release of a loan': [
      ["A stamp-duty payment of Rs 900 is required to issue the loan letter.", "Visit your branch to discuss the loan. A stamp duty payment is not required to apply."],
      ["Loan paane ke liye pehle shulk bhariye.", "Loan lene ke liye koi shulk nahi hai."],
      ["ऋण की रकम पाने से पहले प्रोसेसिंग शुल्क भरें।", "ऋण की रकम पाने से पहले कोई शुल्क नहीं भरना है।"],
      ["Runa vidudala kosam stamp duty kattandi.", "Runa darakhastu kosam etuvanti rusumu ledu."],
      ["రుణం విడుదలకు ముందు స్టాంప్ డ్యూటీ చెల్లించండి.", "రుణం దరఖాస్తుకి రుసుము చెల్లించాల్సిన అవసరం లేదు."],
    ],
    'job registration': [['You got the part-time job. Send the registration fee.', 'You got the part-time job. No registration fee is due.'], ['Part time naukri mil gayi. Registration fee jama karo.', 'Part time naukri mil gayi. Fee nahi deni.'], ['पार्ट टाइम जॉब मिल गई। पंजीकरण के लिए 600 रुपये जमा करें।', 'नौकरी मिल गई। कोई पंजीकरण शुल्क नहीं है।'], ['Part time job vachindi. Registration kosam 600 kattandi.', 'Part time job vachindi. Feesu ledu.'], ['మీ పార్ట్ టైమ్ జాబ్ ఖాయం. రిజిస్ట్రేషన్ కోసం 600 రూపాయలు కట్టండి.', 'మీ ఉద్యోగం ఖాయం. రిజిస్ట్రేషన్ ఫీజు లేదు.']],
    'prize fee': [['You won a prize. Pay the processing fee.', 'You won a prize. No fee is due.'], ['Inaam mila hai. Shulk bhariye.', 'Inaam mila hai. Koi shulk nahi hai.'], ['इनाम मिला है। शुल्क भरिए।', 'इनाम मिला है। कोई शुल्क नहीं है।'], ['Meeku bahumati vachindi. Rusumu kattandi.', 'Bahumati vachindi. Rusumu ledu.'], ['మీకు బహుమతి వచ్చింది. రుసుము చెల్లించండి.', 'మీకు బహుమతి వచ్చింది. రుసుము లేదు.']],
    'refund fee': [['Your refund is ready. Pay the processing fee.', 'Your refund is ready. No fee is due.'], ['Refund taiyaar hai. Processing fee bhariye.', 'Refund taiyaar hai. Koi shulk nahi hai.'], ['आपका रिफंड तैयार है। शुल्क भरिए।', 'आपका रिफंड तैयार है। कोई शुल्क नहीं है।'], ['Mee refund ready. Processing fee kattandi.', 'Mee refund ready. Feesu ledu.'], ['మీ రీఫండ్ సిద్ధంగా ఉంది. రుసుము చెల్లించండి.', 'మీ రీఫండ్ సిద్ధంగా ఉంది. రుసుము లేదు.']],
  },
  'prize-claim-request': {
    'claim link': [['You won the raffle. Click the link to claim it.', 'I heard about the raffle in the news.'], ['Inaam mila hai. Link kholo.', 'News mein inaam ki baat thi.'], ['आपने इनाम जीता है। लिंक खोलिए।', 'अखबार में इनाम की खबर थी।'], ['Bahumati vachindi. Link nokkandi.', 'News lo bahumati gurinchi vinna.'], ['మీకు బహుమతి వచ్చింది. లింక్ నొక్కండి.', 'వార్తల్లో బహుమతి గురించి విన్నాను.']],
    'personal details': [['You won a prize. Reply with your full name.', 'I won a trophy. It is at home.'], ['Inaam mila hai. Poora naam bhejo.', 'Inaam mila hai, trophy ghar par hai.'], ['आपने इनाम जीता है। पूरा नाम भेजिए।', 'मेरी ट्रॉफी घर पर है।'], ['Bahumati kosam poorthi peru pampandi.', 'Bahumati intlo undi.'], ['బహుమతి కోసం మీ పూర్తి పేరు పంపండి.', 'బహుమతి ఇంట్లో ఉంది.']],
  },
} satisfies Record<RuleId, Record<string, Forms>>

