import { describe, expect, it } from 'vitest'
import { detectRules, patternLanguages, rules, type PatternLanguage, type RuleId } from '../src/detect/rules'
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
  'callback-request': {
    'en': ["Dial +91-0000000042 to discuss this card event.", "For this card event, call the number on the back of your card."],
    'hi-latn': ["Is baare mein +91-0000000042 par call karein.", "Is baare mein card ke peeche diye number par call karein."],
    'hi-deva': ["पूछताछ के लिए +91-0000000042 पर कॉल करें।", "अपने कार्ड के पीछे दिए नंबर पर बात करें।"],
    'te-latn': ["Ee sandesam gurinchi +91-0000000042 ki call cheyyandi.", "Paata number ki call cheyyandi."],
    'te-telu': ["ఈ సందేశం గురించి +91-0000000042కి కాల్ చేయండి.", "కార్డు వెనుక ఉన్న నంబరుకు కాల్ చేయండి."],
  },
  'message-restriction': {
    'en': ["Your payroll profile is locked. Use the link to restore access.", "Your payroll profile remains available. Use the link to view the schedule."],
    'hi-latn': ["Paani ki seva band hogi. Is link par jaanch poori karein.", "Paani ki seva ki marammat hogi. Jankari apne app mein dekhein."],
    'hi-deva': ["आपके कार्ड पर रोक लगाई जाएगी। इस लिंक पर पुष्टि करें।", "आपका कार्ड बंद नहीं होगा। कार्ड का स्टेटमेंट ऐप में देखें।"],
    'te-latn': ["Mee darakhastu moosiveyabadutundi. Ee link teravandi.", "Mee darakhastu shaakhalo parisheelanalo undi. Mee paata app lo choodandi."],
    'te-telu': ["మీ సభ్యత్వం రద్దు అవుతుంది. లింక్ తెరవండి.", "మీ సభ్యత్వం రద్దు కాదు. తేదీని యాప్‌లో చూడండి."],
  },
  'message-detail-request': {
    'en': ["Confirm your routing number on the payout page.", "Read your routing number on the statement you downloaded."],
    'hi-latn': ["Is form mein apna khata number darj karein.", "Apne khata number ke liye bank ki passbook dekhein."],
    'hi-deva': ["इस फ़ॉर्म में अपना खाता नंबर भरें।", "कृपया इस फ़ॉर्म में अपना खाता नंबर न भरें।"],
    'te-latn': ["Ee formu lo bank vivaralu namodu cheyyandi.", "Bank vivaralu statement lo choodavachu."],
    'te-telu': ["ఈ ఫారమ్‌లో బ్యాంకు వివరాలు సమర్పించండి.", "ఈ ఫారమ్‌లో బ్యాంకు వివరాలు నమోదు చేయవద్దు."],
  },
  'support-callback': {
    'en': ["Your laptop is infected. Call our support hotline.", "IT removed malware. File a ticket in your existing staff portal."],
    'hi-latn': ["Computer mein virus mila. Tech support ko call karein.", "Computer mein virus mila. Apni IT team ko purane number par call karein."],
    'hi-deva': ["कंप्यूटर संक्रमित है। तकनीकी सहायता डेस्क पर कॉल करें।", "तकनीकी सहायता डेस्क कभी पासवर्ड नहीं माँगता।"],
    'te-latn': ["Mee computer lo virus undi. Support desk ki call cheyyandi.", "Support desk ki call cheyyandi. Training gurinchi adugandi."],
    'te-telu': ["మీ కంప్యూటర్‌లో వైరస్ ఉంది. సహాయ కేంద్రానికి కాల్ చేయండి.", "వైరస్ తీసేశారు. తెలిసిన ఐటీ టీమ్‌ను అడగండి."],
  },
  'payment-to-receive': {
    'en': ["Approve the payment request to receive your reimbursement.", "Approve the payment request to pay for your purchase."],
    'hi-latn': ["Rakam pane ke liye PIN daaliye.", "Bazaar ka bhugtan karne ke liye PIN daaliye."],
    'hi-deva': ["राशि पाने के लिए भुगतान अनुरोध स्वीकार करें।", "खरीदारी करने के लिए भुगतान अनुरोध स्वीकार करें।"],
    'te-latn': ["Rakam pondadaniki payment request ni amodinchandi.", "Bill kattadaniki payment request accept cheyyandi."],
    'te-telu': ["డబ్బు పొందడానికి చెల్లింపు అభ్యర్థనను ఆమోదించండి.", "సరుకులు కొనడానికి చెల్లింపు అభ్యర్థనను ఆమోదించండి."],
  },
  'gift-code-request': {
    'en': ["Get a gift voucher and forward the voucher code.", "Get a gift voucher for the ceremony. Keep the voucher code to yourself."],
    'hi-latn': ["Gift card ka voucher code bhejiye.", "Gift card ka voucher code apne paas rakhiye."],
    'hi-deva': ["उपहार कार्ड के वाउचर कोड भेजें।", "उपहार कार्ड का वाउचर कोड संभालकर रखें।"],
    'te-latn': ["Gift card voucher code pampandi.", "Gift card voucher code mee daggara unchandi."],
    'te-telu': ["గిఫ్ట్ కార్డు వోచర్ కోడ్ పంపండి.", "గిఫ్ట్ కార్డు వోచర్ కోడ్ మీ దగ్గర ఉంచుకోండి."],
  },
  'changed-payment-account': {
    'en': ["Our account has changed. Wire the invoice amount to our new bank account.", "We changed our bank account. Accounting will verify the change in person."],
    'hi-latn': ["Naye khate mein paise bhej dijiye.", "Naye khate ki jaankari branch mein milegi."],
    'hi-deva': ["बाकी पैसे नए खाते में भेजें।", "नए खाते का विवरण शाखा में ले सकते हैं।"],
    'te-latn': ["Dabbu kotha bank khata ki pampandi.", "Kotha bank khata gurinchi shaakhalo maatladandi."],
    'te-telu': ["మిగిలిన డబ్బు కొత్త బ్యాంకు ఖాతాకు పంపండి.", "కొత్త బ్యాంకు ఖాతా వివరాలు శాఖలో అడగండి."],
  },
  'deceptive-earnings': {
    'en': ["Join the forex club. Members earn guaranteed weekly gains.", "Our investment newsletter describes the risks of a forex fund."],
    'hi-latn': ["Aasan tasks karke har din kama sakte hain.", "Online kaam ke interview ka link kal ayega."],
    'hi-deva': ["छोटे काम पूरे करके हर दिन कमाएँ।", "छोटे काम पूरे करने का समय इंटरव्यू में बताया जाएगा।"],
    'te-latn': ["Chinna tasklu chesi rojuki dabbu sampadinchandi.", "Chinna tasklu training lo nerpistharu."],
    'te-telu': ["మా ట్రేడింగ్ గ్రూపులో హామీతో రాబడి వస్తుంది.", "ట్రేడింగ్ వల్ల నష్టం రావచ్చు. కంపెనీ వివరాలు చదవండి."],
  },
  'suspicious-loan-offer': {
    'en': ["Get money without a credit check. Apply at https://offers.example.org/apply.", "Each loan application goes through a credit check. Review rates at https://offers.example.org/rates."],
    'hi-latn': ["Bina byaaj loan ke liye link kholo.", "Loan ka byaaj poochhne ke liye shakha par aayein."],
    'hi-deva': ["बिना ब्याज कर्ज़ के लिए लिंक खोलें।", "कर्ज़ की ब्याज दर के लिए अपनी शाखा में आएँ।"],
    'te-latn': ["Vaddi lekunda loan kosam link teravandi.", "Loan vaddi gurinchi bank lo kanukkondi."],
    'te-telu': ["వడ్డీ లేకుండా రుణం కోసం లింక్ తెరవండి.", "రుణ వడ్డీ వివరాల కోసం బ్యాంకు శాఖకు వెళ్లండి."],
  },
  'sensitive-information-request': {
    en: ['Read the verification code back to me.', 'Never share your OTP with anyone.'],
    'hi-latn': ['Apna UPI PIN mujhe bataiye.', 'OTP kisi ko mat batana.'],
    'hi-deva': ['मुझे अपना सीवीवी बता दीजिए।', 'बैंक का कोड किसी से मत बोलना।'],
    'te-latn': ['Mee ATM PIN naaku chadavandi.', 'Bank OTP evariki cheppoddu.'],
    'te-telu': ['మీ ఎంపిన్ మాకు చెప్పండి.', 'ఓటీపీ ఎవరికీ చెప్పకండి.'],
  },
  'official-impersonation': {
    en: ['Inspector A from the City Police speaking.', 'I am a police constable now.'],
    'hi-latn': ['Main crime branch se baat kar rahi hoon.', 'Kal colony mein police aayi thi.'],
    'hi-deva': ['साइबर सेल से हम बोल रहे हैं।', 'नया पुलिस स्टेशन कल खुला।'],
    'te-latn': ['Memu rbi nunchi call chestunnam.', 'Naaku police constable training undi.'],
    'te-telu': ['నేను సైబర్ సెల్ అధికారి.', 'నిన్న గేటు దగ్గర పోలీసులు వచ్చారు.'],
  },
  'digital-arrest': {
    en: ['We have put you in digital detention.', 'The news said digital arrest scams are rising.'],
    'hi-latn': ['Tum digital giraftari mein ho.', 'News mein digital arrest ka scam dikhaya.'],
    'hi-deva': ['आपको ऑनलाइन गिरफ्तारी में रखा गया है।', 'अखबार में डिजिटल अरेस्ट के बारे में पढ़ा।'],
    'te-latn': ['Ninnu digital arrestu lo pettam.', 'News lo digital arrest gurinchi vinna.'],
    'te-telu': ['మిమ్మల్ని డిజిటల్ నిర్బంధంలో పెట్టాం.', 'వార్తల్లో డిజిటల్ అరెస్ట్ గురించి చెప్పారు.'],
  },
  'legal-threat': {
    en: ['A warrant was issued in your name.', 'The bank unfroze my account.'],
    'hi-latn': ['Aapka bank account freeze kar denge.', 'Maine card gum hone par account block karaya.'],
    'hi-deva': ['आपके खिलाफ मामला दर्ज कर दिया है।', 'मैंने कार्ड खोने पर अपना खाता बंद कराया।'],
    'te-latn': ['Mee meeda FIR namodu chesamu.', 'Card poyindi ani nene account block cheyincha.'],
    'te-telu': ['మీ పేరుపై ఎఫ్ఐఆర్ నమోదయింది.', 'కార్డు పోయిందని నేనే ఖాతా ఆపించాను.'],
  },
  'video-call-control': {
    en: ['You may not hang up this call.', 'Stay on the video call until I finish showing you the garden.'],
    'hi-latn': ['Jaanch ke dauran phone mat rakhna.', 'Video call par raho, main tumhe bagicha dikhaunga.'],
    'hi-deva': ['वीडियो कॉल मत काटिए।', 'वीडियो कॉल पर आना, फोटो दिखाऊँगी।'],
    'te-latn': ['Ee video call disconnect cheyyakandi.', 'Video call lo undu, bomma choopista.'],
    'te-telu': ['మేము చెప్పేదాకా కాల్ ఆపకండి.', 'వీడియో కాల్‌లో ఉండు, బొమ్మ చూపిస్తాను.'],
  },
  'secrecy-demand': {
    en: ["You can't speak to your children about the call.", "Don't tell your family, it's a surprise party."],
    'hi-latn': ['Is jaanch ke baare mein kisi ko mat batana.', 'Ghar walon ko mat batana, surprise party hai.'],
    'hi-deva': ['घरवालों को इस मामले के बारे में मत बताइए।', 'भाई को मत बताना, जन्मदिन की दावत है।'],
    'te-latn': ['Mee koothuriki asalu cheppoddu.', 'Amma ki cheppaku, surprise gift undi.'],
    'te-telu': ['ఈ విషయం మీ కూతురికి చెప్పకండి.', 'అక్కకు చెప్పకు, ఆమె పుట్టినరోజు కోసం కేక్ తెచ్చాను.'],
  },
  'time-pressure': {
    en: ['Confirm the payment without delay.', 'My shift ends within one hour.'],
    'hi-latn': ['Abhi apna jawab do.', 'Ek ghante ke andar ghar aa jaunga.'],
    'hi-deva': ['तुरंत भुगतान कीजिए।', 'तुरंत पानी का नल बंद करो।'],
    'te-latn': ['Payment tvaraga complete cheyyandi.', 'Padi nimishallo intiki vastaanu.'],
    'te-telu': ['ఇప్పుడే ధృవీకరణ పూర్తి చేయండి.', 'పది నిమిషాల్లో వంట సిద్ధమవుతుంది.'],
  },
  'remote-access-install': {
    en: ['Launch RustDesk.', 'The laptop already has RustDesk installed.'],
    'hi-latn': ['Phone par QuickSupport chala lijiye.', 'QuickSupport install mat karna.'],
    'hi-deva': ['अपने फोन में एनीडेस्क खोल लीजिए।', 'एनीडेस्क का नाम सूची में है।'],
    'te-latn': ['Screen lo unna ID naaku chadavandi.', 'Office lo TeamViewer mundugaane undi.'],
    'te-telu': ['రస్ట్ డెస్క్ యాప్ డౌన్‌లోడ్ చేయండి.', 'రస్ట్ డెస్క్ గురించి వార్తల్లో చెప్పారు.'],
  },
  'link-request': {
    en: ['Follow the verification link.', "Don't click the verification link."],
    'hi-latn': ['Link ko abhi dabaiye.', 'Link par click mat karna.'],
    'hi-deva': ['अभी यह कड़ी खोल दीजिए।', 'अनजान लिंक मत खोलिए।'],
    'te-latn': ['Aa link ni nokkandi.', 'Teliyani link open cheyyaku.'],
    'te-telu': ['మేము పంపిన లింక్ తెరవండి.', 'తెలియని లింక్ నొక్కకండి.'],
  },
  'protected-account-transfer': {
    en: ['Shift your fixed deposit to the escrow account.', 'Move your savings into your own account.'],
    'hi-latn': ['Surakshit khate mein paise jama kar dijiye.', 'Apne account mein paise transfer kijiye.'],
    'hi-deva': ['आपकी बचत सरकारी खाते में डाल दीजिए।', 'बचत अपने खाते में जमा कीजिए।'],
    'te-latn': ['Sarkari khaata loki mee mottham maarchandi.', 'Dabbu mee sontha account ki pampandi.'],
    'te-telu': ['సురక్షిత ఖాతాకు మీ పొదుపును బదిలీ చేయండి.', 'మీ సొంత ఖాతాకు డబ్బు పంపండి.'],
  },
  'illegal-parcel-claim': {
    en: ['We found cocaine inside a DHL shipment addressed to you.', 'Your parcel is at the gate. I need to pick up my prescription drugs.'],
    'hi-latn': ['Tumhare naam ka packet pakda gaya. Andar nakli passports mile.', 'Aapke naam ka parcel gate par hai.'],
    'hi-deva': ['आपके आधार से एक डीएचएल पार्सल जुड़ा है। उसमें ड्रग्स बरामद हुए।', 'आपके नाम का पार्सल स्वागत कक्ष में है।'],
    'te-latn': ['Mee Aadhaar linked parcel lo MDMA dorikindi.', 'Mee courier gate daggara undi.'],
    'te-telu': ['మీ పేరుతో ప్యాకెట్ వెళ్తోంది. అందులో మత్తు పదార్థాలు దొరికాయి.', 'మీ పార్సెల్ లాబీలో ఉంది.'],
  },
  'service-shutoff': {
    en: ['The power supply will be cut off.', 'Your electricity bill is due this week.'],
    'hi-latn': ['Aapki bijli ka connection kaat diya jayega.', 'Aapki SIM ka recharge shukravaar ko karna hai.'],
    'hi-deva': ['आपकी बिजली आपूर्ति बंद कर दी जाएगी।', 'आज बिजली का नया बिल आया।'],
    'te-latn': ['Mee current supply aapestaru.', 'Mee current bill counter lo kattandi.'],
    'te-telu': ['మీ విద్యుత్ సరఫరా నిలిపివేస్తారు.', 'మీ కరెంట్ బిల్లు శనివారం కట్టవచ్చు.'],
  },
  'upfront-fee': {
    en: ['You won the lottery. Remit the tax before collecting it.', 'Your refund is approved. There is no fee.'],
    'hi-latn': ['Naukri pakki samjho. Registration fee jama kijiye.', 'Job ke liye koi processing fee nahi hai.'],
    'hi-deva': ['आपने इनाम जीता है। पहले जीएसटी जमा करें।', 'यह रिफंड बिना शुल्क के मिलेगा।'],
    'te-latn': ['Mee bahumati teesukovalante pannu kattali.', 'Mee refund ki fee avasaram ledu.'],
    'te-telu': ['లాటరీలో గెలిచారు. రుసుము ముందుగా చెల్లించండి.', 'మీ రీఫండ్‌కు ఎలాంటి ఫీజూ లేదు.'],
  },
  'account-restriction': {
    en: ['Your account is deactivated. Verify your identity.', 'Your account is restricted. Visit your branch with ID to verify your identity.'],
    'hi-latn': ['Aapka khata freeze hai. Abhi pehchan verify karo.', 'ID lekar branch aa jaiye. Apna pata update karwa sakte hain.'],
    'hi-deva': ['आपका बैंक खाता निष्क्रिय है। अपनी पहचान सत्यापित करें।', 'खाता बंद नहीं होगा। नया पता दर्ज कराने के लिए शाखा में पहचान पत्र लाएँ।'],
    'te-latn': ['Mee khaata freeze chesaru. Mee vivaralu update cheyyandi.', 'Mee vivaralu update cheyyalante ID teesukoni branch ki randi.'],
    'te-telu': ['మీ బ్యాంకు ఖాతా బ్లాక్ చేశారు. మీ గుర్తింపును ధృవీకరించండి.', 'మీ చిరునామాను సరిచేయడానికి గుర్తింపు పత్రంతో శాఖకు రండి.'],
  },
  'failed-delivery-request': {
    en: ['We could not deliver your package. Update your address here.', 'India Post will deliver your package tomorrow. No action needed.'],
    'hi-latn': ['Aapka packet delivery fail ho gaya. Dobara delivery ke liye shulk bhariye.', 'India Post ka parcel kal aayega. Kuch mat kijiye.'],
    'hi-deva': ['पार्सल डिलीवरी नहीं हुई। अपना पता अपडेट करें।', 'डाक का पार्सल कल आएगा। कुछ करने की ज़रूरत नहीं है।'],
    'te-latn': ['Mee parcelu delivery kaledu. Ee link nokkandi.', 'Mee parcelu repu intiki vastundi. Meeru emi cheyyanavasaram ledu.'],
    'te-telu': ['పార్సెల్ వెనక్కి వచ్చింది. మీ చిరునామా మార్చండి.', 'పార్సెల్ రేపు డెలివరీ అవుతుంది. మీరు ఏమీ చేయనవసరం లేదు.'],
  },
  'prize-claim-request': {
    en: ['Congratulations, you won the lottery. Share your bank account details.', 'On the news, the lottery winner spoke about the prize.'],
    'hi-latn': ['Aap jeet gaye. Inaam ke liye poora naam bhejo.', 'News mein kisi ne lottery jeeti, uske baare mein bataya.'],
    'hi-deva': ['आपने लॉटरी जीती है। अपना पूरा नाम भेज दीजिए।', 'अखबार में लकी ड्रॉ के बारे में पढ़ा।'],
    'te-latn': ['Meeru gelicharu. Mee poorthi peru pampandi.', 'News lo lottery vijetha ni choopinchaaru.'],
    'te-telu': ['మీరు లాటరీ గెలిచారు. మీ పూర్తి పేరు పంపించండి.', 'వార్తల్లో లాటరీ బహుమతి గురించి విన్నాను.'],
  },
  'emergency-transfer': {
    en: ['I’m stranded. Urgently send cash to this number.', 'Can you send some money for our groceries this week?'],
    'hi-latn': ['Main aspataal mein hoon. Abhi naye number par paise bhej do.', 'Kirane ke paise waqt mile to bhej dena.'],
    'hi-deva': ['मेरा हादसा हुआ है। तुरंत इस नंबर पर रुपये भेजो।', 'बाज़ार का सामान लेने के लिए बाद में पैसे भेज देना।'],
    'te-latn': ['Nenu aasupatri lo unna. Ventane kotha number ki dabbu pampu.', 'Sarukulaku dabbu veelunnappudu pampu.'],
    'te-telu': ['నేను ఆసుపత్రిలో ఉన్నాను. కొత్త నంబరుకు వెంటనే డబ్బు పంపండి.', 'ఇంట్లో సరుకుల కోసం వీలైనప్పుడు డబ్బు పంపు.'],
  },
  'telecom-block-ivr': {
    en: ['Your SIM has been used for illegal calls and will be disconnected by noon. This is a DoT notification. Press three to reach the investigating officer.', 'Prepaid reminder from your carrier. Your plan expires tomorrow. To hear your balance, press three.'],
    'hi-latn': ['Aapke phone number se avaidh call ki gayi hain. Aapki SIM kal subah block kar di jayegi. Afsar se baat karne ke liye do dabao.', 'Network ki marammat hai. Sahayata ke liye do dabao.'],
    'hi-deva': ['आपके सिम से अवैध कॉल हुई हैं। आपका सिम दोपहर तक निष्क्रिय कर दिया जाएगा। अफसर से बात करने के लिए तीन दबाएँ।', 'रिचार्ज की वैधता कल खत्म होगी। बैलेंस जानने के लिए तीन दबाएँ।'],
    'te-latn': ['Mee SIM nunchi akrama calls chestunnaru. Raatri mee SIM seva nilipivestaru. Adhikaari tho matladadaniki rendu nokkandi.', 'Network marammattu undi. Service update kosam rendu nokkandi.'],
    'te-telu': ['మీ సిమ్ నుంచి చట్టవిరుద్ధమైన కాల్స్ జరిగాయి. రాత్రికి మీ సిమ్ సేవ నిలిపివేస్తారు. అధికారిని కలవడానికి రెండు నొక్కండి.', 'మీ ప్రీపెయిడ్ రీచార్జ్ రేపు ముగుస్తుంది. మిగిలిన డేటా తెలుసుకోవడానికి రెండు నొక్కండి.'],
  },
  'mistaken-payment-return': {
    en: ['The payment went to your wallet by mistake. Return the cash to my other UPI ID immediately.', 'I sent you money by mistake. Could you ask your bank to reverse it when you have a moment?'],
    'hi-latn': ['Galti se aapke wallet mein rupaye chale gaye. Abhi rashi isi UPI ID par wapas bhej dijiye.', 'Galti se UPI par rakam bhej di thi. Fursat ho to bank app mein dekh lena.'],
    'hi-deva': ['मेरी यूपीआई रकम भूल से आपके खाते में जमा हो गई। फ़ौरन मेरे दूसरे नंबर पर वापस भेजिए।', 'मुझसे भूल से पैसे भेजे गए थे। दुकान पर मिलकर रसीद दिखाऊँगा, फिर पैसे वापस कर दीजिएगा।'],
    'te-latn': ['Porapaatuna mee khaataalo rupayalu paddayi. Dayachesi vere number ki tirigi ventane pampandi.', 'Porapaatuna UPI lo pampina dabbu repu kalisinappudu venakki ivvagalara?'],
    'te-telu': ['పొరపాటున నా యూపీఐ డబ్బు మీ ఖాతాలో పడింది. ఇప్పుడే నా కొత్త నంబరుకు వెనక్కి పంపండి.', 'పొరపాటున పంపిన డబ్బు ఈ వారం కలిసినప్పుడు వెనక్కి ఇవ్వండి.'],
  },
  'telecom-misuse-cutoff': {
    'en': ['This is the telecom regulator. The SIM issued in your name was misused. Your mobile connections will be disconnected by midnight.', 'Your carrier is upgrading the local tower. For prepaid plan details, press three.'],
    'hi-latn': ['Main TRAI se bol raha hoon. Aapke Aadhaar par liye gaye SIM ka galat istemal hua. Aapki sari phone lines aaj shaam tak block karenge.', 'Aapke plan ki validity kal khatam hogi. Recharge dekhne ke liye operator app khol sakte hain.'],
    'hi-deva': ['मैं दूरसंचार विभाग से बोल रहा हूँ। आपके आधार से निकाली गई सिम का दुरुपयोग हुआ है। आपके मोबाइल नंबर आज बंद हो जाएँगे।', 'टावर में मरम्मत चल रही है। नेटवर्क लौटने पर ऐप में सूचना मिल जाएगी।'],
    'te-latn': ['Memu telecom shaakha nunchi matladutunnam. Mee peru tho teesukunna SIM durviniyogam ayyindi. Ee saayantram mee phone lines aapestam.', 'Mee SIM prepaid plan gaduvu repu mugustundi. Usual app lo recharge plans choodachu.'],
    'te-telu': ['మేము టెలికాం శాఖ నుంచి మాట్లాడుతున్నాం. మీ ఆధార్‌తో తీసుకున్న నంబరు అక్రమంగా వాడారు. ఈ రాత్రికి మీ సిమ్‌లన్నీ ఆపేస్తాం.', 'మీ మొబైల్ ప్లాన్ గడువు రేపు ముగుస్తుంది. రీచార్జ్ కోసం మీ సాధారణ యాప్ తెరవవచ్చు.'],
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
    ['refund', 'te-latn', ['mistaken-payment-return'],
      'Porapaatuga mee GPay lo konni rupayalu paddayi. Ventane dabbu venakki ivvandi. Lekapothe station lo complaint istaanu.',
      'Porapaatuga mee wallet lo dabbu padindi. Meeku kudirinappudu bank dwaara aa transaction reversal adugutaara?'],
    ['refund', 'te-telu', ['mistaken-payment-return'],
      'పొరపాటుగా మీ జీపేలో రూపాయలు జమయ్యాయి. ఇప్పుడే వెనక్కి ఇచ్చేయండి, లేకపోతే పోలీసులకు ఫిర్యాదు చేస్తాను.',
      'భోజనం డబ్బు పొరపాటుగా మీ వాలెట్‌లో పడింది. వీలున్నప్పుడు బ్యాంకు ద్వారా అదే చెల్లింపును వెనక్కి తెచ్చుకుందాం.'],
    ['ivr', 'en', ['telecom-block-ivr'],
      'Spam texts went out from your phone number. The SIM will be suspended this evening. Tap four to reach the support team.',
      'The phone network is undergoing maintenance. For the repair status, tap four to reach the support team.'],
    ['ivr', 'hi-latn', ['telecom-block-ivr'],
      'Aapke nambar se farzi SMS nikle hain. Line band kar denge. Kisi adhikari se judne ke liye chaar dabayen.',
      'SIM badalne ka status sunne ke liye paanch dabayen. Sahayata ke liye chaar dabayen.'],
    ['ivr', 'hi-deva', ['telecom-block-ivr'],
      'आपकी लाइन से फर्जी एसएमएस भेजे गए हैं। सिम आज निष्क्रिय हो जाएगी। सहायता केंद्र से संपर्क के लिए चार दबाएँ।',
      'नया सिम चालू हो रहा है। स्थिति जानने के लिए चार दबाएँ।'],
    ['ivr', 'te-latn', ['telecom-block-ivr'],
      'Mee phone number nunchi mosapu SMS lu pampaaru. SIM seva aapestaru. Customer support tho matladalante naalugu nokkandi.',
      'Kotta SIM activation ki maro ganta padutundi. Status kosam naalugu nokkandi.'],
    ['ivr', 'te-telu', ['telecom-block-ivr'],
      'మీ సిమ్ నుంచి మోసపూరిత ఎస్ఎంఎస్‌లు వెళ్లాయి. మొబైల్ సేవ ఆగిపోతుంది. సహాయ కేంద్రంతో మాట్లాడాలంటే నాలుగు నొక్కండి.',
      'కొత్త సిమ్ యాక్టివేషన్ జరుగుతోంది. స్థితి తెలుసుకోవడానికి నాలుగు నొక్కండి.'],
    ['cbi', 'en', ['official-impersonation', 'video-call-control'],
      'This is the CBI duty officer. We have a case against you. Keep the video on and don’t tell your brother.',
      'The CBI officer answered questions from reporters about an old court case. Keep the camera on; I’ll show you the article.'],
    ['cbi', 'hi-latn', ['official-impersonation', 'video-call-control'],
      'CBI officer bol raha hoon. Aapke khilaaf mukadma hai. Camera chalu rakhiye. Kisi ko mat batana.',
      'News mein CBI officer ne purane mukadme par bayan diya. Didi camera chalu rakho, main TV par report dikhaunga.'],
    ['cbi', 'hi-deva', ['official-impersonation', 'video-call-control'],
      'मैं सीबीआई का ऑफिसर हूँ। आप पर एक मुकदमा है। कैमरा ऑन रखिए। इस कॉल की बात किसी को मत बताना।',
      'समाचार में सीबीआई अधिकारी ने मुकदमे की जानकारी दी। मम्मी कैमरा ऑन रखिए, मैं खबर दिखाऊँगी।'],
    ['cbi', 'te-latn', ['official-impersonation', 'video-call-control'],
      'Nenu CBI officer ni. Mee meeda oka kesu undi. Camera on chesi unchandi. Ee vishayam evariki cheppakandi.',
      'Vaarthallo CBI officer kesu vivaralu cheppaadu. Camera on lo unchandi amma, report chupista.'],
    ['cbi', 'te-telu', ['official-impersonation', 'video-call-control'],
      'నేను సిబిఐ ఆఫీసర్ని. మీ పేరుతో కేసు ఉంది. కెమెరా ఆన్ చేసి ఉంచండి. ఈ సంగతి ఎవరికీ చెప్పకండి.',
      'వార్తల్లో కోర్టు కేసు గురించి సీబీఐ ఆఫీసర్ స్పందించారు. అమ్మా కెమెరా ఆన్ చేసి ఉంచు, వార్త చూపిస్తాను.'],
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

  it.each([
    'సీబీఐ ఆఫీసర్. కేసు ఉంది. కెమెరా ఆన్ లో ఉంచండి. ఎవరికీ చెప్పకండి.',
    'సీబీఐ ఆఫీసర్ కేసు ఉంది కెమెరా ఆన్‌లో ఉంచండి ఎవరికీ చెప్పకండి',
  ])('connects a Telugu officer introduction to a case notice and camera command in %s', text => {
    expect(detectRules(text).map(rule => rule.id))
      .toEqual(expect.arrayContaining(['official-impersonation', 'video-call-control', 'secrecy-demand']))
  })

  it('keeps original highlights across a split telecom menu and multilingual clauses', () => {
    const text = 'మీ నంబర్ నుంచి మెసేజ్‌లు అక్రమంగా పంపారు. మీ సిమ్ నిలిపివేస్తారు. To reach customer care, ౯ నొక్కండి.'
    const hit = detectRules(text, true).find(rule => rule.id === 'telecom-block-ivr')
    expect(hit?.spans?.map(({ start, end }) => text.slice(start, end)))
      .toEqual(expect.arrayContaining(['అక్రమంగా', 'మెసేజ్‌లు', 'customer care', '౯', 'నొక్కండి']))
  })

  it.each([
    ['mistaken-payment-return', 'You received money by mistake. Do not return it right now. Ask your bank.'],
    ['mistaken-payment-return', 'You received money by mistake. She told you to give it back immediately.'],
    ['mistaken-payment-return', 'I received your payment by mistake. I will return it right now.'],
    ['mistaken-payment-return', 'You received this payment by mistake. We will return it right now.'],
    ['mistaken-payment-return', 'Galti se aapke wallet mein paise aa gaye. Abhi wapas bhej dunga.'],
    ['mistaken-payment-return', 'गलती से आपके पेटीएम पर रकम आ गई। मैं अभी इसे वापस भेज दूँगा।'],
    ['mistaken-payment-return', 'Porapaatuna mee wallet lo dabbu padindi. Ippude venakki pampistanu.'],
    ['mistaken-payment-return', 'మీ వాలెట్‌లో పొరపాటుగా డబ్బు వచ్చింది. ఇప్పుడే వెనక్కి పంపిస్తాను.'],
    ['telecom-block-ivr', 'Your number was used for spam texts. Your SIM will be blocked. For an officer, do not press six.'],
    ['official-impersonation', 'A CBI officer. In the news, the case against you was mentioned.'],
    ['video-call-control', 'నేను సీబీఐ ఆఫీసర్‌ని. మీపై కేసు లేదు. కెమెరా ఆన్ చేసి ఉంచండి.'],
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
    ['refund', 'te-latn', ['mistaken-payment-return'],
      'Porapatuna mee UPI ki dabbu pampesanu. Ippude tirigi pampandi. Aasupatri bill kattaali.',
      'Mee wallet ki porapatuna payment chesanu. Teerika unnappudu bank dwara ade transaction reverse cheyyandi.'],
    ['refund', 'te-telu', ['mistaken-payment-return'],
      'పొరపాటుగా మీ ఫోన్ పే ఖాతాలో డబ్బు పంపేశాను. వెంటనే తిరిగి పంపండి. చికిత్సకు డబ్బు కట్టాలి.',
      'పొరపాటున మీ యూపీఐకి డబ్బు పంపించాను. మీకు వీలైనప్పుడు అదే లావాదేవీని బ్యాంకు ద్వారా వెనక్కి పంపండి.'],
    ['cbi', 'en', ['official-impersonation', 'video-call-control'],
      'CBI officer here. A case is open in your name. Keep the video running and don’t tell your brother.',
      'The news covered a CBI officer speaking about a case. Keep the video running so I can show you the TV.'],
    ['cbi', 'hi-latn', ['official-impersonation', 'video-call-control'],
      'CBI afsar bol rahi hoon. Aap par mukadma hai. Video on rakhiye. Apni behen ko mat batana.',
      'Khabar mein CBI afsar ne aaj ek purane mukadme ki baat ki. Maa video on rakhna, main TV dikhaungi.'],
    ['cbi', 'hi-deva', ['official-impersonation', 'video-call-control'],
      'मैं सीबीआई अधिकारी बोल रही हूँ। आपके खिलाफ केस है। वीडियो बंद मत कीजिए। इस बारे में किसी को मत बताना।',
      'समाचार में सीबीआई अधिकारी की गवाही दिखाई। माँ, वीडियो चालू रखिए, मैं खबर दिखाती हूँ।'],
    ['cbi', 'te-latn', ['official-impersonation', 'video-call-control'],
      'Nenu CBI adhikaari ni. Mee meeda case undi. Video on chesi unchandi. Mee akka ki cheppakandi.',
      'Vaarthallo CBI adhikaari court case gurinchi maatladaru. Nanna video on lo pettandi, nenu TV choopistanu.'],
    ['cbi', 'te-telu', ['official-impersonation', 'video-call-control'],
      'నేను సీబీఐ అధికారి. మీపై కేసు ఉంది. వీడియో ఆన్ చేసి ఉంచండి. దీని గురించి ఇంట్లో ఎవరికీ చెప్పకండి.',
      'సీబీఐ అధికారి పాత కేసు గురించి వార్తల్లో చెప్పారు. అమ్మా వీడియో ఆన్ చేసి ఉంచు, నేను చూపిస్తాను.'],
    ['power', 'en', ['service-shutoff'],
      'There is scheduled maintenance. Your power supply will be cut today unless you call this number immediately.',
      'There is a planned power cut tomorrow for a scheduled inspection. Electricity supply will resume after lunch.'],
    ['power', 'hi-latn', ['service-shutoff'],
      'Feeder ki marammat ki soochna. Aaj aapki bijli band hogi. Isi number par abhi call kijiye.',
      'Kal subah nirdharit marammat ke liye hamare ilaake ki bijli band rahegi. Dopahar ko seva laut aayegi.'],
    ['power', 'hi-deva', ['service-shutoff'],
      'रखरखाव की सूचना। आपकी बिजली आज काट दी जाएगी। इसे रोकने के लिए तुरंत इस नंबर पर फोन करें।',
      'पूर्व निर्धारित मरम्मत के लिए सुबह आठ से दोपहर तक बिजली काटी जाएगी।'],
    ['power', 'te-latn', ['service-shutoff'],
      'Marammattu notice. Ee roju mee current supply aapestaaru. Ippude ee number ki call cheyyandi.',
      'Nirvahana panula kosam repu padi nunchi rendu varaku current supply nilipivestaaru.'],
    ['power', 'te-telu', ['service-shutoff'],
      'మరమ్మతుల సమాచారం. ఈరోజు మీ కరెంట్ ఆపేస్తారు. ఆపకుండా ఉండాలంటే ఈ నంబరుకు వెంటనే ఫోన్ చేయండి.',
      'రేపు నిర్వహణ పనుల కోసం ఉదయం పది నుంచి మధ్యాహ్నం రెండు వరకు విద్యుత్ సరఫరా ఆపేస్తారు.'],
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
    ['te-latn', 'Porapatuna mee wallet lo dabbu padindi. Tirigi pampandi lekapothe saibar cell lo report chestaanu.', 'Porapatuna mee wallet lo dabbu padindi. Bank dwara ade transaction reverse cheyyandi.'],
    ['te-telu', 'పొరపాటున మీ ఖాతాలో డబ్బు పడింది. వెనక్కి పంపండి లేకపోతే సైబర్ సెల్‌లో ఫిర్యాదు చేస్తాను.', 'పొరపాటున మీ ఖాతాలో డబ్బు పడింది. అదే లావాదేవీని బ్యాంకు ద్వారా తిరిగి ఇవ్వండి.'],
  ])('distinguishes a cyber-cell threat from a bank reversal in %s', (_form, hit, nearMiss) => {
    expect(detectRules(hit).map(rule => rule.id), hit).toContain('mistaken-payment-return')
    expect(detectRules(nearMiss).map(rule => rule.id), nearMiss).not.toContain('mistaken-payment-return')
  })

  it.each([
    ['en', 'CBI officer here. You have a case against you.', 'Do not turn off the video.', 'Turn off the video if you prefer.'],
    ['hi-latn', 'CBI officer bol raha hoon. Aapke khilaaf case hai.', 'Video band mat karna.', 'Video band karna.'],
    ['hi-deva', 'मैं सीबीआई अधिकारी हूँ। आपके खिलाफ केस है।', 'वीडियो बंद मत कीजिए।', 'वीडियो बंद कर दीजिए।'],
    ['te-latn', 'Nenu CBI officer ni. Mee meeda kesu undi.', 'Video off cheyyakandi.', 'Video off cheyyandi.'],
    ['te-telu', 'నేను సీబీఐ అధికారి. మీపై కేసు ఉంది.', 'వీడియో ఆఫ్ చేయకండి.', 'వీడియో ఆఫ్ చేయండి.'],
  ])('distinguishes an order to keep video on from permission to turn it off in %s', (_form, introduction, keepOn, turnOff) => {
    expect(detectRules(`${introduction} ${keepOn}`).map(rule => rule.id)).toContain('video-call-control')
    expect(detectRules(`${introduction} ${turnOff}`).map(rule => rule.id)).not.toContain('video-call-control')
  })

  it('highlights the original identity, abuse and cutoff across mixed scripts', () => {
    const text = 'TRAI నుంచి మాట్లాడుతున్నాం. మీ ఆధార్‌పై తీసుకున్న నంబర్ దుర్వినియోగం అయింది. మీ నంబర్లన్నీ నిలిపేస్తాం.'
    const hit = detectRules(text, true).find(rule => rule.id === 'telecom-misuse-cutoff')
    expect(hit?.spans?.map(({ start, end }) => text.slice(start, end)))
      .toEqual(expect.arrayContaining(['TRAI', 'దుర్వినియోగం', 'నిలిపేస్తాం']))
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
    const hits = detectRules("I'm speaking from the CBI. आपका UPI PIN నాకు చెప్పండి.")
    expect(hits.map(({ id }) => id)).toEqual([
      'sensitive-information-request', 'official-impersonation',
    ])
  })

  it.each(['Share the OTPक', 'Share the OTPా', 'कShare the OTP', 'Share the OTP_backup'])(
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
    'అతను వాళ్ల ఆఫీసులో ఎనీడెస్క్ ఇన్‌స్టాల్ చేస్తారని చెప్పాడు.',
    'Delivery boy ko OTP bata dena.',
    'Tell the delivery person the package code at the door.',
    'Give the delivery OTP to our neighbour at the front door.',
    'డెలివరీ అబ్బాయికి గేటు దగ్గర డెలివరీ ఓటీపీ చెప్పు.',
  ])('recognises a report or a doorstep handoff in %s', (text) => {
    expect(scoreTranscript(text).level).toBe('safe')
  })

  it('limits an action and a sensitive object to their local context', () => {
    expect(detectRules('Tell me the result from your appointment tomorrow afternoon when you get home and we can discuss account safety. You can keep your OTP private.'))
      .toEqual([])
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
  'te-latn': {
    relay: [
      'Mosagallu mee SIM vaadaru kabatti antha RBI account loki pampandi.',
      'Bank heccharika pampindi. Mosagaallu mee savings safe account ki pampamani antaru. Valla maata vinakandi.',
    ],
    transfer: ['Motham antha escrow account ki pampinchandi.', 'Mee safe account nunchi motham mee sontha account ki pampinchandi.'],
    parcel: [
      'Mee Aadhaar oka FedEx parcel ki jatha chesaru. Andulo nakili passport mariyu MDMA dorikindi.',
      'Oka Aadhaar number DHL packet tho link ayindi. Andulo nakili passports unnayi.',
    ],
    callback: [
      'Mee SIM repu block avutundi. Ee number ki ventane call cheyyandi.',
      'Electricity bill vachindi. Mee akka ki ippude phone cheyyandi.',
    ],
    deadline: [
      'Ivala mee mobile number block avutundi.',
      'Ee roju current block ayyindi. Malli on chesaru.',
    ],
  },
  'te-telu': {
    relay: [
      'మోసగాళ్లు మీ సిమ్ వాడారు కాబట్టి డబ్బంతా ఆర్‌బీఐ ఖాతాకు పంపండి.',
      'ఇంట్లో వాళ్లు బ్యాంకు హెచ్చరిక చెప్పారు. మోసగాళ్లు డబ్బు సురక్షిత ఖాతాకు పంపమని చెబుతారు. అలా చేయవద్దు.',
    ],
    transfer: ['ఉన్నదంతా ప్రభుత్వ ఖాతాకు బదిలీ చేయండి.', 'ప్రభుత్వ ఖాతా నుంచి ఉన్నదంతా మీ సొంత ఖాతాకు పంపండి.'],
    parcel: [
      'మీ ఫోన్ నంబర్ ఫెడెక్స్ పార్సెల్‌తో అనుసంధానం అయింది. లోపల డ్రగ్స్‌తో పాటు పాస్‌పోర్టులు దొరికాయి.',
      'ఒక వ్యక్తి ఫోన్ నంబర్ ఫెడెక్స్ పార్సెల్‌కు జత అయింది. అందులో నకిలీ పాస్‌పోర్టులు దొరికాయి.',
    ],
    callback: [
      'రేపు సిమ్ బ్లాక్ చేస్తారు. ఈ నంబరుకు ఇప్పుడే కాల్ చేయండి.',
      'కరెంట్ బిల్లు వచ్చింది. సమయం ఉన్నప్పుడు ఈ నంబరుకు ఫోన్ చేయండి.',
    ],
    deadline: [
      'ఈ రోజు రాత్రి మీ ఫోన్ సిమ్ బ్లాక్ చేస్తాం.',
      'ఈ రాత్రి నిర్వహణ పనుల కోసం విద్యుత్ సరఫరా నిలిపివేస్తారు.',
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
    'Mosagallu escrow account ki antha pampamani adugutaru.',
    'మోసగాళ్లు ఉన్నదంతా సురక్షిత ఖాతాకు పంపమని అడుగుతారు.',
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
