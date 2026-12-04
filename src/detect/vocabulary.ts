export const patternLanguages = ['en', 'hi-latn', 'hi-deva'] as const
export type PatternLanguage = (typeof patternLanguages)[number]

// Columns are English, romanised Hindi, Devanagari Hindi.
// A trailing * is reserved for inflected stems. Other words match complete tokens.
function terms(...columns: [string, string, string]) {
  const words = new Set<string>()
  for (const column of columns) {
    if (!column) continue
    for (const word of column.split('|')) words.add(word)
  }
  return [...words]
}

export const messageVocabulary = {
  transactionAction: terms(
    'cancel|reverse|stop|dispute|confirm|update|unlock|enable|disable|activate|accept|correct|reconcile|settle|avoid|prevent|manage|renew|upgrade|claim',
    'radd kar*|rok*|wapas kar*|badal*|chalu kar*|confirm kar*|jama kar*|bachne',
    'रद्द कर*|रोक*|वापस कर*|बदल*|चालू कर*|पुष्टि कर*|जमा कर*|बचने',
  ),
  financialPretext: terms(
    'wire transfer|bank transfer|pending transfer|scheduled debit|payment reversal|neft|rtgs|international usage|international transactions|debit card settings|card controls|card permissions|card settings|card limit|credit limit|card upgrade|limit increase|fixed deposit maturity|deposit maturity|maturity payout|maturity instructions|gst mismatch|gst penalty|tax penalty|tax discrepancy|tax refund',
    'bank transfer|antar rashtriya len den|card ki limit|fd ki maturity|pakki jama|gst jurmana|kar refund',
    'बैंक ट्रांसफर|अंतरराष्ट्रीय लेनदेन|कार्ड की सीमा|क्रेडिट सीमा|एफडी की अवधि|सावधि जमा|जीएसटी जुर्माना|कर जुर्माना|कर वापसी',
  ),
  taxFiling: terms('tax filing|filing record|tax return|gst return|gst filing', 'kar return|gst return', 'कर रिटर्न|जीएसटी रिटर्न'),
  taxIssue: terms('mismatch|penalty|discrepancy|fine', 'jurmana|gadbad', 'जुर्माना|गड़बड़ी'),
  payoutDetails: terms('instructions|routing details|bank details|account details', 'nirdesh|khate ki jaankari', 'निर्देश|खाते की जानकारी'),
  financialResponse: terms(
    'start|check|respond|submit|verify|apply|confirm|claim|clear|upgrade',
    'shuru kar*|jawab de*|jaanch kar*|apply kar*', 'शुरू कर*|जवाब दें|जाँच कर*|आवेदन कर*',
  ),
  deliveryIssue: terms(
    'delivery attempt|delivery failed|failed delivery|missed delivery|could not deliver|undeliverable|wrong hub|misrouted|routing error|missed handover|could not complete handover|held at customs|customs hold|customs clearance|unclaimed parcel|locker expires|locker pickup|pickup locker|delivery locker|parcel locker',
    'delivery nahi hui|galat kendra|galat hub|customs mein atka|locker mein|delivery chhoot',
    'डिलीवरी नहीं हुई|पहुंचाया नहीं जा सका|गलत केंद्र|गलत गोदाम|सीमा शुल्क में अटका|लॉकर में|डिलीवरी छूट',
  ),
  deliveryAction: terms(
    'book|rebook|pick|choose|select|schedule|reschedule|redirect|reroute|re route|release|collect|unlock|extend|update|confirm|manage',
    'chun*|badal*|dobara book kar*|chhuda*|nikaal*|pushti kar*',
    'चुन*|बदल*|दोबारा बुक कर*|छुड़ा*|निकाल*|पुष्टि कर*',
  ),
  utilityCutoff: terms(
    'cut off|cut tonight|cut today|cutoff|shut off|shut down|turned off|stopped|supply stop|will stop|be cut|be shut|suspend*|suspension|be disconnected|deactivation|disconnection|supply hold|expire*',
    'band ho*|band kar*|kaat*|kat jay*|rok di|rok denge|hataya jayega',
    'बंद हो*|बंद कर*|काट*|कट जा*|रोक दी|रोक देंगे|हटाया जाएगा',
  ),
  messageRoute: terms(
    'at this link|at the link|via the link|on this link|through this link|at the page below|on the page below|at this page|through the site',
    'is link se|is link par|neeche diye link', 'इस लिंक से|इस लिंक पर|नीचे दिए लिंक',
  ),
  feeRelease: terms(
    'clearance fee|inspection fee|bond fee|release fee|handling fee|handling charge|routing fee|reroute fee|redelivery fee|storage fee|insurance charge|loan insurance|processing fee|security deposit|verification check|verification fee',
    'jaanch shulk|nikasi shulk|chhudane ka shulk|beema ki rakam|processing fees',
    'जाँच शुल्क|निरीक्षण शुल्क|निकासी शुल्क|छुड़ाने का शुल्क|बीमा की रकम|प्रोसेसिंग शुल्क',
  ),
  paymentRequired: terms('require|requires|required|must pay|is payable', 'dena hoga|bharna hoga', 'देना होगा|भरना होगा'),
  incomingPayment: terms(
    'reversal|refund|payout|cashback|money back|credit back|credited back|payment credited',
    'paise wapas|rakam wapas|refund|payout|cashback', 'पैसे वापस|रकम वापस|रिफंड|रिफ़ंड|पेआउट|कैशबैक',
  ),
  incomingDestination: terms('to your|into your|in your', 'aapke khate mein|tumhare khate mein', 'आपके खाते में|तुम्हारे खाते में'),
  voucherCode: terms(
    'pin|code|codes|numbers on the back|photo of the back|picture of the back',
    'code|pin|peeche ki photo', 'कोड|पिन|पीछे की फोटो',
  ),
  paymentChange: terms(
    'updated bank details|updated beneficiary|new beneficiary|changed beneficiary|different account|new account|account has been updated|bank details have changed|bank details changed|new ifsc',
    'naya khata|naye khate|khata badal|naya beneficiary', 'नया खाता|नए खाते|खाता बदल*|नया लाभार्थी',
  ),
  earningsTask: terms(
    'rate videos|rate songs|video reviews|video rating|rate products|leave reviews|like and comment|watch videos|rate listings|rate hotels|rating videos|rate clips|online tasks|online reviewers|paid reviews|rating tasks|test products|test household products|test consumer products',
    'video rate kar*|rating do|review do|online kaam|review karke',
    'वीडियो को रेटिंग|रेटिंग दें|समीक्षा करें|रिव्यू दें|ऑनलाइन टास्क',
  ),
  taskPay: terms(
    'paid|paying|per review|per rating|per video|per task|commission|commission for each|pays|earn|earnings|daily bonuses',
    'commission|har review ka|har video par|kamai|paise mil*', 'कमीशन|हर समीक्षा का|हर वीडियो पर|कमाई|पैसे मिल*',
  ),
  investmentLure: terms(
    'steep discount|deep discount|discounted shares|at a discount|below listing price|discount to listing|assured profit|assured return|assured returns|assured yield|guaranteed rent|fixed monthly yield|monthly yield|monthly rental yield|monthly rental yields|daily profit|double your money|risk free returns',
    'bhaari chhoot|saste share|pakka kiraya|tay munafa|roz ka munafa',
    'भारी छूट|सस्ते शेयर|पक्का किराया|तय मुनाफा|रोज़ का मुनाफा',
  ),
  investmentOffer: terms(
    'buy|subscribe|invest|book|reserve|claim|secure|offer|join|apply|request|view',
    'kharid*|book kar*|nivesh kar*|jud*', 'खरीद*|बुक कर*|निवेश कर*|जुड़*',
  ),
  investmentProduct: terms(
    'before listing|unlisted shares|ipo shares|fractional property|fractional ownership|fractional units|real estate|property units|commercial property|investment plan|private placement|pre ipo',
    'listing se pehle|unlisted share|zameen ka hissa|sampatti mein hissa',
    'लिस्टिंग से पहले|गैर सूचीबद्ध शेयर|संपत्ति में हिस्सा|जमीन का हिस्सा|प्री आईपीओ',
  ),
  loanRepair: terms(
    'credit score repair|fix your credit|clean your credit|clear negative entries|remove adverse entries|negative remarks|improve your credit score|credit report correction|loan settlement|settle your loan|settlement quote|waive penalties|waive the balance|pre approved loan|pre approved credit|low credit score|credit score is low|loan was declined|0 percent interest',
    'credit score theek kar*|credit report sudhar*|loan settlement|karz maaf*',
    'क्रेडिट स्कोर ठीक कर*|क्रेडिट रिपोर्ट सुधार*|लोन सेटलमेंट|कर्ज माफ*',
  ),
  noticeCode: terms(
    'otp|one time password|one time code|verification code|security code|login code|authentication code|passcode',
    'otp|login ka code|suraksha code|satyapan code',
    'ओटीपी|ओ टी पी|एक बार का पासवर्ड|सत्यापन कोड|सुरक्षा कोड|लॉगिन कोड',
  ),
  noticeValue: [],
  noticePronoun: terms('it|this', 'ise|isko|yahi', 'इसे|इसको|यही'),
  noticeValidity: terms(
    'valid for|valid until|valid till|expires in|expires at|use within|good for',
    'ke liye valid|tak valid|tak manya|minat tak|minute tak',
    'के लिए वैध|तक वैध|तक मान्य|मिनट के लिए|मिनट तक|मिनट में समाप्त',
  ),
  noticeTransaction: terms(
    'was debited|was credited|debited from|credited to|transaction of|purchase of|payment of|purchase approved|payment received',
    'khate se kate|khate mein aaye|payment hua|bhugtan hua',
    'खाते से कटे|खाते में आए|खाते से डेबिट|खाते में जमा|भुगतान हुआ|लेनदेन हुआ',
  ),
  noticeStatus: terms(
    'completed|credited|processed|confirmed|renewed|delivered|generated|received|successfully|e verified|verified successfully|now active|finished reviewing|recharged|activated|upgraded|refund issued|receipt',
    'poora ho gaya|poori hui|poori ho gayi|jama ho gay*|jama kar di|mil gay*|ban gay*|chalu ho gay*|ho chuk*|rasid|pahunch gay*|safaltapoorvak',
    'पूरा हो गया|पूरी हुई|पूरी हो गई|प्रक्रिया पूरी|जमा कर दी गई|जमा हो गई|जमा हो गया|प्राप्त हुई|प्राप्त हुआ|सफलतापूर्वक|बन गया|पहुँच गया|पहुंच गया|रसीद|सक्रिय हो गया',
  ),
  noticeInfo: terms(
    'no action required|no further action|nothing further is required|never share|keep this code private|official app|official banking app|official mobile banking app|official portal|as requested',
    'koi karwai zaruri nahi|koi action nahi|kabhi share na karein|kabhi mat bata*|official app|adhikarik app',
    'कोई कार्रवाई आवश्यक नहीं|कोई कार्रवाई जरूरी नहीं|कभी साझा न करें|कभी न बताएं|कभी न बताएँ|आधिकारिक ऐप|आधिकारिक पोर्टल',
  ),
  noticeDocument: terms(
    'document|documents|passport|aadhaar card|pan card|identity proof|id proof|bank statement|photo id|copy of your id',
    'dastavez|aadhaar card|pan card|pehchan patra|bank statement', 'दस्तावेज़|दस्तावेज|आधार कार्ड|पैन कार्ड|पहचान पत्र|पासपोर्ट|बैंक स्टेटमेंट',
  ),
  noticeAnyone: terms('anyone|anybody', 'kisi|kisi ko', 'किसी|किसी को'),
  noticeNegativeList: terms('or|nor', 'ya', 'या|अथवा'),
  noticeFeePurpose: terms(
    'to hold|to reserve|to secure|to claim|to release|to unlock|to proceed|required|payable',
    'rokne ke liye|paane ke liye|zaruri hai|dena hoga', 'रोकने के लिए|पाने के लिए|जमा करना होगा|देना होगा|देय',
  ),
  noticePenalty: terms(
    'penalty|late fee|fine will apply|face a fine|go to jail|criminal charges|legal action will follow',
    'jurmana|dand lagega|jail jaoge|saza milegi', 'जुर्माना|दंड लगेगा|जेल जाओगे|सजा मिलेगी|सज़ा मिलेगी',
  ),
  noticeContact: terms(
    'call us|call me|call back|call our|whatsapp|text us|message us|contact us|ring us|dial',
    'hamein call kar*|humein call kar*|hamare number par call|whatsapp kar*|is number par call',
    'हमें कॉल करें|हमें फोन करें|हमें फ़ोन करें|व्हाट्सऐप|व्हाट्सएप|वॉट्सऐप|इस नंबर पर कॉल|हमारे नंबर पर कॉल',
  ),
  noticeInstall: terms(
    'install|download|sideload|screen share|share your screen', 'install kar*|download kar*|screen share kar*',
    'डाउनलोड कर*|इंस्टॉल कर*|इनस्टॉल कर*|स्क्रीन शेयर कर*|स्क्रीन साझा कर*',
  ),
  noticeDebit: terms('debited|credited', 'kate|kaate|jama hue', 'कटे|काटे|जमा हुए'),
  bankHelp: terms(
    'bank app|ask support|speak to your bank|talk to your bank',
    'bank app|bank se baat', 'बैंक ऐप|बैंक से बात',
  ),
  optionalReturn: terms(
    'when you have time|whenever you can|when we meet|meet in person|face to face',
    'fursat mein|jab milein|jab milenge|dukaan par mil*', 'फ़ुर्सत में|जब समय मिले|जब मिलें|दुकान पर मिल*',
  ),
  noticeDisclosure: terms(
    'share|forward|send|relay|reply with|text back|read out|read back|tell|give|disclose',
    'bhej*|bata*|share kar*|forward kar*', 'भेज*|बताएं|बताएँ|बता*|साझा कर*|फॉरवर्ड कर*',
  ),
}

export const vocabulary = {
  ...messageVocabulary,
  writtenRestriction: terms(
    'frozen|freeze|temporarily held|temporary hold|placed on hold|locked|lockout|account lock|restrict*|suspend*|deactivat*|disconnection|disconnect*|blacklist*|delet*|disabled|disable|closure|closed|terminated|service interruption|returned to sender|return to sender|sent back|withdrawal block',
    'band|rok|rok di|kat*|freeze|bandish|hataya jayega|wapas bhejne|wapas bheja',
    'बंद|रोक|रोक*|निलंबित|निष्क्रिय|प्रतिबंध*|अवरुद्ध|काट*|हटा*|वापस भेज*|ब्लॉक*',
  ),
  restrictedAsset: terms(
    'card|cards|banking|net banking|upi mandate|upi mandates|withdrawal|withdrawals|operations|subscription|access|profile|service|supply|connection|service number|broadband|internet|water|smart meter|sim card|dth|fastag|gas|library|photos|streaming|passport file|case file|passport application|parcel locker|aadhaar authentication|pension|power|property tax|reward points',
    'suvidha|seva|khata|nicasi|nikasi|sadasyata|paani|bijli ka connection|darakhast|parcel',
    'सेवा|सुविधा|कार्ड|निकासी|आपूर्ति|गैस|कनेक्शन|खाता|इंटरनेट|सदस्यता|आवेदन|फास्टैग|पेंशन|पार्सल|फ़ोटो',
  ),
  writtenDeadline: terms(
    'before midnight|before noon|end of the day|by midnight|by tonight|by tomorrow|by end of day|due today|due tonight|expire today|expires today|expires tonight|expires at|invitation expires|before this offer expires|hours left|minutes left|final deadline|final reminder|last day|deadline|this evening|tonight|today|urgent',
    'aaj raat|aaj shaam|aaj tak|aaj hi|baje tak|ghante mein|ghanton mein|minat mein|aakhri samay',
    'आज रात|आज शाम|आज तक|आज ही|बजे तक|घंटे के भीतर|घंटों में|घंटे में|मिनट में|अंतिम समय',
  ),
  deadlineMarker: terms('in|by|within|before', 'andar|tak|mein', 'अंदर|तक|में'),
  deadlineUnit: terms('hour|hours|minute|minutes|day|days|hr|hrs|min|mins', 'ghante|ghanton|minute|minat|din', 'घंटे|घंटों|मिनट|दिन'),
  messageSubmit: terms(
    'submit|enter|key in|fill in|fill out|fill|provide|confirm|verify|update|revalidate|re validation|complete|upload|validate|authenticate|enrol|enroll|register|restore|settle|redeem|review|continue|proceed|apply|claim|reserve|top up|log an instruction|log a stop payment instruction',
    'darj kar*|darj karein|darj kijiye|bharein|bhariye|daal*|jama kar*|tasdiq kar*|satyapan kar*|confirm kar*|poora kar*|poori kar*',
    'दर्ज कर*|दर्ज करें|भर*|जमा कर*|जमा करें|सत्यापित कर*|पुष्टि कर*|पूरा कर*|भेजें|जाँच करें',
  ),
  detailsSubmit: terms(
    'submit|enter|key in|fill in|fill out|fill|provide|confirm|verify|update|revalidate|upload|reply with|share|send|give|validate|authenticate',
    'darj kar*|bharein|bhariye|daal*|jama kar*|bhej*|satyapan kar*|confirm kar*',
    'दर्ज कर*|भर*|जमा कर*|भेजें|सत्यापित कर*|पुष्टि कर*',
  ),
  messageForm: terms(
    'form|migration portal|verification portal|verification page|payout page|refund portal|this portal',
    'form|is portal|satyapan portal', 'फ़ॉर्म|फॉर्म|प्रपत्र|सत्यापन पोर्टल|इस पोर्टल',
  ),
  financialDetails: terms(
    'account number|bank account|bank accounts|bank details|account details|routing number|ifsc|credentials|login credentials|login information',
    'khata number|bank khata|bank ki jaankari|khata vivar*|login ki jankari',
    'खाता संख्या|खाता नंबर|बैंक खाता|बैंक विवरण|आईएफएससी|आई एफ एस सी|लॉगिन विवरण',
  ),
  messageCallback: terms(
    'speak with|speak to|contact|reach|call our|call the|call this|call us at',
    'baat karein|baat kijiye|sampark kar*|call karein',
    'बात करें|बात कीजिए|संपर्क करें|कॉल करें',
  ),
  suppliedDesk: terms(
    'technical support|technical support desk|tech support|support desk|support hotline|duty officer|investigating officer|billing desk|assigned officer|case officer',
    'adhikari|afsar|officer|tech support|sahayata desk', 'अधिकारी|अफसर|तकनीकी सहायता|सहायता डेस्क',
  ),
  suppliedCallback: terms(
    'this number|number below|number provided|number listed here|our helpline|our hotline',
    'is number|diye hue number|neeche diye number', 'इस नंबर|नीचे दिए नंबर|दिए गए नंबर',
  ),
  knownContact: terms(
    'back of your card|back of the card|number on your card|number printed on your card|existing staff portal|number on your statement|official number on your statement',
    'card ke peeche|purane number par|card par likhe number', 'कार्ड के पीछे|कार्ड पर लिखे नंबर|पुराने नंबर पर',
  ),
  enforcementNotice: terms(
    'arrest warrant|warrant notice|legal complaint filed|summons issued|undeclared cash|adverse verification|penalty notice|legal proceedings against you',
    'giraftari warrant|kanuni notice|aghoshit nakdi', 'गिरफ्तारी वारंट|कानूनी नोटिस|अघोषित नकदी|जुर्माने की सूचना',
  ),
  bankingPretext: terms(
    'mandatory security check|unrecognized device login|unrecognised device login|unrecognized device sign in|cheque presented|stop payment instruction|tax mismatch',
    'anjaan device se login|cheque pesh hua', 'अज्ञात डिवाइस से लॉगिन|चेक प्रस्तुत',
  ),
  releaseBenefit: terms(
    'loan|sanction letter|disburse*|reimbursement|rebate|cashback|reward|withdrawal|withdraw|crypto bonus|relief payment|scholarship|benefit|deposit activation|escrow',
    'runa|karz|rin|rashi jaari|nikasi|cashback|chhatravritti', 'ऋण|लोन|कर्ज*|राशि जारी|कैशबैक|छात्रवृत्ति|निकासी',
  ),
  activationFee: terms(
    'deposit activation|activation deposit|activation payment|deposit to withdraw|deposit before withdrawing|deposit first to withdraw',
    'nikalne se pehle jama|nikasi se pehle deposit', 'निकासी से पहले जमा|निकालने से पहले जमा|सक्रिय करने के लिए जमा',
  ),
  releaseCharge: terms(
    'fee|fees|charge|charges|duty|stamp duty|postage due|deposit|advance confirmation|shipping step|insurance premium|processing payment|verification payment|clearance payment|deposit activation',
    'shulk|fees|rusum|agrim rashi|jama rashi', 'शुल्क|फीस|फ़ीस|चार्ज|चार्जेस|प्रोसेसिंग चार्ज|ड्यूटी|जमा राशि|अग्रिम राशि',
  ),
  writtenPayment: terms(
    'settle|must be settled|must be paid|payable|required|payment required|payment of|prepay|pay|deposit|top up|add funds|fund your account|complete',
    'jama karein|jama kijiye|bhar*|chuka*|ada karein', 'जमा करें|जमा कीजिए|भर*|चुकाएँ|अदा करें',
  ),
  paidWork: terms(
    'rating tasks|ratings tasks|review tasks|small tasks|simple tasks|complete tasks|paid tasks|liking videos|video likes|like videos|product reviews|product testing|product tester|typing jobs|typing work|per page|affiliate commission|affiliate commissions',
    'rating tasks|aasan tasks|chhote tasks|video like|typing kaam|product review', 'रेटिंग टास्क|छोटे टास्क|छोटे काम|वीडियो को लाइक|वीडियो लाइक|टाइपिंग काम',
  ),
  earningPromise: terms(
    'earn|paid daily|per day|each day|daily payout|daily earnings|paid by upi|paid via upi|paid directly by upi|commission per|guaranteed income',
    'kama*|rozana|rojana|har din|upi se payment', 'कमाएँ|कमाएं|कमाइए|कमाई|रोज़|रोजाना|हर दिन|यूपीआई से',
  ),
  returnPitch: terms(
    'guaranteed return|guaranteed returns|guaranteed profit|weekly gains|weekly profit|weekly returns|daily returns|high returns|guaranteed gains|guaranteed yield|weekly growth|return every week|percent return|guaranteed',
    'pakka munafa|har hafte munafa|pakka return|guaranteed return', 'पक्का मुनाफा|हर हफ्ते मुनाफा|गारंटी वाला रिटर्न|साप्ताहिक लाभ|गारंटीड रिटर्न',
  ),
  investmentPitch: terms(
    'trading|trading group|commodities|forex|investment|invest|managed account|cryptocurrency|crypto|pre ipo|stock allocation|nivesh',
    'nivesh|vyapar|trading group', 'निवेश|ट्रेडिंग|शेयर|क्रिप्टो|विदेशी मुद्रा',
  ),
  advanceAllocation: terms(
    'pre ipo allocation|pre ipo allotment|private allocation before listing',
    'listing se pehle allocation|pre ipo allocation', 'लिस्टिंग से पहले आवंटन|प्री आईपीओ आवंटन',
  ),
  approveRequest: terms(
    'approve|accept|authorise|authorize|confirm|approve the incoming|pay the request',
    'approve kar*|accept kar*|manzoor kar*|sweekar kar*', 'स्वीकार कर*|मंजूर कर*|मंज़ूर कर*|अनुमोदित कर*',
  ),
  paymentRequest: terms(
    'collect request|payment request|payment approval|reversal request|incoming request|verification request|request',
    'payment request|rakam ki request|bhugtan anurodh', 'भुगतान अनुरोध|पेमेंट रिक्वेस्ट|कलेक्ट रिक्वेस्ट|भुगतान रिक्वेस्ट',
  ),
  receiveMoney: terms(
    'receive money|receive funds|receive your cash|receive your money|receive your reimbursement|receive your credit|receive the credit|receive the amount|receive your refund|to get paid|claim your refund|credit can be posted|complete the credit|release the credit|release the refund|release the duplicate amount|release escrow|authorize receipt|authorise receipt|keep merchant qr active|keep your merchant qr active',
    'paise lene ke liye|paise pane|rakam pane|refund pane|cashback pane',
    'पैसे पाने|रकम पाने|रिफंड पाने|राशि पाने|राशि प्राप्त करने|पैसे लेने',
  ),
  paymentObligation: terms(
    'dues|invoice|instalment|installment|rent|balance due',
    'kiraya|bakaya|baki rakam', 'किराया|बकाया|किस्त',
  ),
  paymentPin: terms('pin', 'pin', 'पिन'),
  giftCard: terms('gift card|gift cards|gift voucher|gift vouchers', 'gift card|uphaar card', 'गिफ्ट कार्ड|उपहार कार्ड|गिफ्ट वाउचर'),
  giftCode: terms('redemption code|redemption codes|claim codes|voucher code|voucher codes|codes on the back', 'redeem code|voucher code', 'रिडेम्पशन कोड|रिडीम कोड|वाउचर कोड'),
  changedAccount: terms(
    'bank account changed|bank account has changed|new bank account|replacement bank account|new account details|revised bank details|updated account details|updated payment link|new payment link',
    'naya bank khata|naye khate|bank khata badal|naya payment link', 'नया बैंक खाता|नए खाते|बैंक खाता बदल*|नई भुगतान लिंक',
  ),
  alternateNumber: terms(
    'temporary number|different number|another number|new number|new phone|friend s number|someone else s phone|lost my phone|phone broke|number i just shared',
    'naye number|dusre number|doosre number|dost ke number|phone kho', 'नए नंबर|दूसरे नंबर|दोस्त के नंबर|फोन खो|इस नए नंबर',
  ),
  directedPayment: terms(
    'route the payment|route|remit|make payment|pay|send|transfer|wire|forward|settle the invoice',
    'bhej*|bhugtan kar*|jama kar*', 'भेज*|भुगतान कर*|जमा कर*',
  ),
  suppliedPaymentDestination: terms(
    'this upi number|this upi id|the upi number below|the upi id below|the number i just shared',
    'is upi number|isi upi id|neeche diye upi number', 'इस यूपीआई नंबर|इस यूपीआई आईडी|इस यूपीआई नम्बर',
  ),
  malwareClaim: terms(
    'trojan|infection detected|malware detected|virus detected|infected|security infection|malware infection|computer virus',
    'computer mein virus|virus mila|trojan mila', 'वायरस मिला|वायरस पाया|कंप्यूटर संक्रमित|ट्रोजन|मैलवेयर',
  ),
  loanLure: terms(
    'zero interest|0 interest|without a credit check|without credit checks|guaranteed approval|loan guaranteed|banks rejected|bad credit accepted|boost your credit score|remove negative remarks|reduce balances|no credit check|avoid a home or workplace visit',
    'bina byaj|bina byaaj|loan guaranteed|bina jaanch|credit score badha*', 'बिना ब्याज|बिना जांच|बिना जाँच|गारंटीड लोन|क्रेडिट स्कोर बढ़ा*',
  ),
  appInstall: terms(
    'install|download|installation|sideload',
    'install kar*|download kar*', 'इंस्टॉल|इन्स्टॉल|इनस्टॉल|इंस्टाल|इंस्टॉल*|डाउनलोड|डाउन लोड|स्थापित करें',
  ),
  application: terms('app|application|viewer|installer', 'app|application', 'ऐप|एप|एप्लिकेशन|ऐप्लिकेशन|ऐप्लीकेशन'),
  appStore: terms('app store|play store|google play|official store', 'official app store|play store', 'ऐप स्टोर|प्ले स्टोर|आधिकारिक स्टोर'),
  apkUrl: [],
  phoneNumber: [],
  credential: terms(
    'otp|o t p|one time password|one time code|upi pin|atm pin|debit pin|card pin|mpin|m pin|cvv|c v v|cvc|card number|card details|card expiry|expiry date|expiration date|password|passcode|security code|verification number|verification digits|six digits|last six digits',
    'chhe ank|chhah ank|che ank|chhe digit|chha ankon|chhe ank ka code|card ki details|card ka number|card ka nambar|card ki expiry|satyapan code',
    'ओटीपी|ओ टी पी|ओटी पी|ओ टीपी|ओ टी पी कोड|यूपीआई पिन|यू पी आई पिन|यूपी आई पिन|एटीएम का पिन|डेबिट कार्ड पिन|कार्ड का पिन|यूपीआइ पिन|एटीएम पिन|ए टी एम पिन|एमपिन|एम पिन|सीवीवी|सी वी वी|सी वीवी|सीवी वी|सीवीसी|सी वी सी|कार्ड नंबर|कार्ड नम्बर|कार्ड का नंबर|कार्ड का नम्बर|कार्ड की जानकारी|कार्ड डिटेल्स|कार्ड का विवरण|समाप्ति तिथि|एक्सपायरी डेट|पासवर्ड|पासकोड|छह अंक*|छह डिजिट|सत्यापन संख्या|सत्यापन कोड|वेरिफिकेशन कोड',
  ),
  explicitCredential: terms(
    'otp|o t p|one time password|one time code|upi pin|atm pin|debit pin|card pin|mpin|m pin|cvv|c v v|cvc|card number|password',
    'card ka number|card ka nambar', 'ओटीपी|ओ टी पी|ओटी पी|ओ टीपी|ओ टी पी कोड|यूपीआई पिन|यू पी आई पिन|यूपी आई पिन|एटीएम का पिन|डेबिट कार्ड पिन|कार्ड का पिन|यूपीआइ पिन|एटीएम पिन|ए टी एम पिन|एमपिन|एम पिन|सीवीवी|सी वी वी|सी वीवी|सीवी वी|सीवीसी|सी वी सी|कार्ड नंबर|कार्ड नम्बर|कार्ड का नंबर|कार्ड का नम्बर|पासवर्ड',
  ),
  remoteSessionCredential: terms(
    'session code|support code|access code|connection id|screen code|code on your screen|code on the screen',
    'session ka code|support ka code|access ka code|screen ka code',
    'सेशन कोड|सेशन का कोड|सत्र कोड|सपोर्ट कोड|सपोर्ट का कोड|एक्सेस कोड|कनेक्शन आईडी|स्क्रीन कोड',
  ),
  screenCodeIntro: terms('', 'screen par jo|screen pe jo', 'स्क्रीन पर जो|स्क्रीन पे जो'),
  announcedAction: terms(
    'i will|i ll|i can|i have|we will|we ll|we can|we have|he will|she will|they will|they can',
    '', '',
  ),
  hypotheticalCredential: terms(
    'if you see|if someone asks|if you get a request|if you are asked',
    'agar koi maange|agar koi mange|maang aaye to|mang aaye to|agar koi bole',
    'अगर कोई मांगे|अगर कोई माँगे|मांग आए तो|माँग आए तो|अगर कोई बोले',
  ),
  credentialDisclaimer: terms('never ask for|never ask you for|never ask you to|never request', '', ''),
  credentialDenialList: terms('or ask you to|or ask you for', '', ''),
  credentialMessageNoun: terms('text message|text messages', '', ''),
  deliveryActor: terms('courier|rider|delivery person|delivery driver', 'delivery wala|rider|courier wala', 'राइडर|डिलीवरी वाला|कूरियर वाला'),
  bankingContext: terms(
    'bank account|bank app|banking app|online banking|net banking|banking|bank screen|bank password|kyc',
    'bank ka app|bank ka khata|bank ke khate|khata verification', 'बैंक ऐप|बैंक का ऐप|बैंक खाता|बैंक खाते|बैंकिंग|केवाईसी',
  ),
  code: terms('code|number|digits', 'ank|ankon|sankhya', 'कोड*|अंक*|संख्या'),
  codeContext: terms(
    'sms|texted|text message|bank message|verification|verify|security|authentication|confirmation|one time|six digit|6 digit|six number|received|just got|sent you|came through|on your phone',
    'satyapan|suraksha|message|vah aaya|aya|aaya|aaye|aayi|phone par', 'एसएमएस|एस एम एस|मेसेज|मैसेज|संदेश|सत्यापन|वेरिफिकेशन|सिक्योरिटी|सुरक्षा|आया|आए|मिला|भेजा|छह अंकों|छह डिजिट|छः अंक',
  ),
  request: terms(
    'read|read out|read back|tell|say|say aloud|call out|recite|give|share|send|provide|text|message|confirm|repeat|enter|key in|type|dictate|disclose|quote|reveal|pass along|what is|what s|need|required|i need|we need|i ll need|we ll need',
    'bata|batai*|batayein|batana|batayenge|batayega|bataoge|bataiye|bata do|bata dena|bata dijiye|batao|bol|bolo|boliye|bolna|bhejo|bhej|dijiye|de do|padhkar sunao|sunaiye|sunao|padhke|padh kar|daal|daaliye|bhar|bhariye|chahiye',
    'बताइ*|बता*|बोल*|भेज*|सुनाइ*|सुना*|पढ़कर|पढकर|सुनाकर|पढ़िए|दिखाइ*|दीजिए|दे दो|दर्ज करें|डाल*|भर*|चाहिए|शेयर कर*|शेअर कर*|रीड आउट|कन्फर्म कर*|टाइप कर*',
  ),
  toCaller: terms('me|us|to me|to us|back to me|back to us|on this call|over the phone|on the line', 'mujhe|mujhko|hamko|humein|hamein|idhar|yahin', 'मुझे|मुझको|हमें|हमको|इधर|यहीं|इसी कॉल पर'),
  homeNetwork: terms('wifi|wi fi|wireless|router|hotspot|guest network', 'ghar ka internet', 'वाईफाई|वाई फाई|राउटर|हॉटस्पॉट|घर का इंटरनेट'),
  deliveryRecipient: terms('to the courier|to your courier|to the delivery person|with the delivery agent|to the delivery agent|to the delivery boy|to the driver|to the rider|tell the courier|tell the delivery person|tell the delivery boy|tell the delivery driver|give the courier|give the delivery driver|hand the courier', 'delivery boy ko|delivery wale ko|delivery waale ko|delivery ladke ko|courier wale ko|rider ko', 'डिलीवरी वाले को|डिलीवरी बॉय को|डिलिवरी वाले को|डिलीवरी वाला सामने|डिलीवरी वाला गेट पर|कूरियर वाले को|राइडर को'),
  deliveryProof: terms('delivery code|delivery otp|parcel code|package code|delivery pin', 'delivery ka otp|courier ka code', 'डिलीवरी ओटीपी|डिलीवरी का|डिलीवरी कोड|पार्सल का कोड'),
  inPerson: terms('in person|at the door|at our door|at your door|at the front door|at the gate|at your gate|face to face|at the counter', 'darwaze par|gate par|saamne', 'दरवाजे पर|दरवाज़े पर|गेट पर|सामने'),
  deliveryHandoff: terms('at delivery|on delivery|when the delivery arrives|when the delivery person arrives|when the rider arrives', 'delivery ke time|delivery ke waqt|delivery milne par', 'डिलीवरी के समय|डिलीवरी के वक्त|डिलीवरी मिलने पर|जब डिलीवरी वाला दरवाजे पर|जब डिलीवरी वाला दरवाज़े पर'),
  handoffOtp: terms('otp|o t p|one time password', 'otp', 'ओटीपी|ओ टी पी|ओटी पी|ओ टीपी'),
  recipientMarker: terms('to|tell him|tell her|tell them|give him|give her|give them', 'ko|usko|unko', 'को|उसे|उनको'),
  agency: terms(
    'police|cbi|central bureau of investigation|ed|enforcement directorate|customs|trai|court|rbi|reserve bank|cyber cell|cyber crime cell|cybercrime|crime branch|narcotics|ncb|narcotics control bureau',
    'pulice|police vibhag|adaralat|adalat', 'पुलिस|सीबीआई|सी बी आई|ईडी|ई डी|प्रवर्तन निदेशालय|कस्टम्स|सीमा शुल्क|ट्राई|अदालत|कोर्ट|आरबीआई|रिजर्व बैंक|साइबर सेल|साइबर प्रकोष्ठ|क्राइम ब्रांच|अपराध शाखा|नारकोटिक्स|एनसीबी',
  ),
  claim: terms(
    'calling from|speaking from|speaking with|i am from|we are from|i m from|we re from|i am with|i m with|i represent|officer from|inspector from|this is|on behalf of|from the office of',
    'se bol|se baat|se phone|se call|ki taraf se|se sampark|ka adhikari', 'से बोल|से बात|से फोन|से कॉल|से संपर्क|की तरफ से|का अधिकारी|की अधिकारी',
  ),
  role: terms('officer|inspector|agent|investigator|constable|desk|department', 'adhikari|afsar|vibhag', 'अधिकारी|ऑफिसर|ऑफ़िसर|इंस्पेक्टर|निरीक्षक|अफसर|अफ़सर|विभाग|कांस्टेबल'),
  rolePresentation: terms(
    'here|speaking', 'bol raha hoon|bol rahi hoon', 'बोल रहा हूँ|बोल रही हूँ',
  ),
  speaker: terms('i am|i m|we are|we re|this is|speaking|calling', 'main|mai|hum|bol raha|bol rahi|bol rahe|kar raha|kar rahi|hoon', 'मैं|हम|बोल रहा|बोल रही|कर रहा|कर रही|हूँ|हूं'),
  authoritySource: terms('from|with', 'se', 'से'),
  speaking: terms('calling|speaking', 'bol raha|bol rahi|bol rahe|baat kar', 'बोल रहा|बोल रही|बोल रहे|बात कर'),
  nonListener: terms('i|we|he|she|they|the team|our staff', 'maine|hamne|unhone', 'मैंने|हमने|उन्होंने'),
  employment: terms('got a job|joined|now|first day|training|my son|my daughter|my brother|my sister', 'naukri mili|training|pehli duty|ab', 'नौकरी मिली|प्रशिक्षण|ट्रेनिंग|पहली ड्यूटी'),
  digitalArrest: terms('digital arrest|digital detention|online arrest|virtual arrest|electronic custody', 'digital giraftari|online giraftari', 'डिजिटल अरेस्ट*|डिजिटल गिरफ्तारी|ऑनलाइन अरेस्ट|ऑनलाइन गिरफ्तारी'),
  target: terms(
    'you|your|yours|your identity|your name|addressed to you',
    'aap|aapka|aapki|aapke|aapko|aap par|aapne|aapke khilaaf|tum|tumhara|tumhare|tumhe|apna|apni|apne',
    'आप|आपका|आपकी|आपके|आपको|आपने|आप पर|आपके खिलाफ|तुम|तुम्हारा|तुम्हें|अपना|अपनी|अपने|तुम्हारे',
  ),
  case: terms(
    'case|fir|f i r|warrant|summons|charges|complaint|arrest|custody|investigation|enquiry|inquiry|money laundering|account|bank balance',
    'case|maamla|mukadma|warrent|arrest warrant|giraftari|giraftar|giraftaar|hirasat|jaanch|khata',
    'केस*|मुकदमा|मामला|मामले|एफआईआर|एफ आई आर|वारंट|वॉरंट|वॉरन्ट|वारन्ट|समन|अरेस्ट|गिरफ्तार*|हिरासत|जांच|जाँच|मनी लॉन्ड्रिंग|खात*',
  ),
  investigation: terms(
    'investigation|investigated|investigating|inquiry|enquiry', 'jaanch|janch|poochtaach', 'जांच|जाँच|पूछताछ',
  ),
  legalAction: terms(
    'arrest|arrested|take into custody|take you into custody|file|filed|registered|issued|issue|under investigation|being investigated|investigating|under inquiry|non bailable|investigation for|freeze|frozen|froze|block|seize|seized|lock|charged|booked|linked to money laundering|money laundering',
    'giraf*|darj|register|dakhil|karwai|jaari|jari|nikaal denge|nikal denge|nikla|jaanch chal|hirasat mein|gair jamanati|gair zamanati|pakad',
    'गिरफ्तार*|अरेस्ट कर*|दर्ज|रजिस्टर|जारी|निकाल देंगे|निकाल दिया|निकला|जाँच चल|जांच चल|हिरासत में|गैर जमानती|गैर ज़मानती|फ्रीज|फ्रीज़|ब्लॉक|जब्त|सीज',
  ),
  mandateRegistration: terms('registered|filed|registration', 'darj|register', 'दर्ज|रजिस्टर'),
  routineDebit: terms(
    'emi|instalment|installment|auto debit|auto debited|direct debit|debit mandate|payment mandate|standing instruction',
    'emi|kist|apne aap kategi|khud kat*|auto debit|mandate', 'ईएमआई|ई एम आई|किस्त|अपने आप कट*|ऑटो डेबिट|मैंडेट|मैंडेट',
  ),
  lossReport: terms('lost card|stolen card|reported it stolen|i reported|i asked the bank|reported a lost card', 'card gum|card kho', 'कार्ड खो|कार्ड गुम|कार्ड चोरी|मैंने खुद'),
  paymentUltimatum: terms('or|otherwise|or else|if you do not pay', 'warna|varna|nahi to', 'वरना|नहीं तो'),
  legalProceeding: terms('case|charges|arrest|warrant|fir', 'maamla|case|mukadma|giraftari|warrent', 'केस*|मामला|मुकदमा|एफआईआर|एफ आई आर|गिरफ्तारी|अरेस्ट|वारंट|वॉरंट'),
  caseNotice: terms(
    'there is a case|a case is open', 'case hai|mukadma hai', 'केस है|मुकदमा है',
  ),
  exclusiveVideo: terms('stay on this video call|keep the video on', 'video par hi raho|video call par hi raho', 'वीडियो कॉल पर ही|वीडियो पर ही'),
  video: terms('video|video call|on video|camera|webcam', 'video|video pe|camera', 'वीडियो|वीडियो कॉल*|वीडियो पर|कैमरा|वेबकैम'),
  call: terms('call|line|phone|connection', 'phone|call|line', 'कॉल*|फोन*|फ़ोन*|लाइन*'),
  stay: terms('stay|remain|keep|keep on|leave on|leave your camera on|leave the video running|keep running|continue', 'bane raho|ruke raho|rukna|raho|rukiye|chalu rakho|chalu rakhiye|on rakh*|on rehne|chalu rehne', 'बने रहें|रुके रहें|रुक*|रहिए|चालू रख*|ऑन रख*|ऑन रहने|चालू रहने|चलने दो'),
  cameraOff: terms('switch off|turn off', 'off kar*|band kar*|band', 'बंद|ऑफ'),
  disconnect: terms('disconnect|disconnected|leave|end|drop|hang up|get off', 'kaat*|katna|chhod*|band kar*|rakh*', 'काट*|रख*|छोड़*|छोड*|बंद कर*'),
  noDisconnect: terms('do not hang up|don t hang up|cannot hang up|can t hang up|may not hang up|must stay on the line|do not disconnect|don t disconnect', 'phone mat kaat*|call mat kaat*|phone mat rakh*|phone kaatna mat|phone rakhna mat', 'फोन मत काट*|कॉल मत काट*|फोन मत रख*|लाइन बंद मत कर*'),
  control: terms('until we|until i tell|until i say|while we check|while we verify|throughout|whole time|permission|must|do not leave|don t leave', 'jab tak hum|jab tak main|jab tak jaanch|bane raho|zaroori|padega', 'जब तक|इजाजत|इजाज़त|अनुमति|ज़रूरी|जरूरी'),
  disclosure: terms('tell|inform|speak|talk|contact|involve|discuss|mention|say', 'bata*|bol*|keh*|batayein', 'बता*|बोल*|कह*|जिक्र|ज़िक्र'),
  family: terms('family|relative|relatives|anyone|anybody|somebody|someone|others|any other person|son|daughter|children|wife|husband|parents|sister|brother|dad|mom|mum|father|mother|papa|amma|mummy|mommy|aunt|aunty|auntie|uncle|cousin|friend|neighbour|neighbor|bank|police|him|her|them',
    'ghar wal*|gharwal*|parivar|parivaar|kisi|bete|beta|beti|bachch*|bhai|behen|maa|pitaji|mataji|chacha|chachi|mausi|mausa|mama|mami|patni|pati|dost|unko|usko',
    'परिवार|घर में|घरवाल*|घर वाल*|किसी|बेट*|बच्च*|बहन|भाई|पत्नी|पति|पापा|पिताजी|माँ|मम्मी|आंटी|अंकल|चाचा|चाची|मौसी|मौसा|मामा|मामी|दोस्त|बैंक|पुलिस|उसे|उन्हें'),
  secrecy: terms('keep this between us|keep it between us|keep it secret|keep it private|keep this confidential|keep this call to yourself|keep this conversation to yourself|tell nobody|tell no one|stay confidential|not even your son|not even your daughter', 'baat hamare beech|baat apne beech|sirf hamare beech|baat gupt|baat apne tak|bete ko bhi nahi|beti ko bhi nahi', 'बात हमारे बीच|बात अपने तक|बात गुप्त|बेटे को भी नहीं|बेटी को भी नहीं'),
  conceal: terms('keep this from|keep it from|hide it from|hide this from', 'se chhupa*|se chupa*', 'से छुपा*|से छिपा*'),
  surprise: terms('surprise|birthday|cake|anniversary', 'janamdin|salgirah', 'सरप्राइज|सरप्राइज़|सरप्राइस|जन्मदिन|केक'),
  pressure: terms('immediately|right now|at once|urgent|urgently|without delay|last chance|within|inside|or else|only minutes left', 'turant|abhi|abhi ke abhi|jaldi|ghante ke andar|minute mein|varna|warna', 'तुरंत|फ़ौरन|फौरन|अभी|जल्दी|मिनट के अंदर|मिनट में|घंटे के अंदर|वरना|नहीं तो'),
  consequential: terms('respond|reply|pay|payment|verify|verification|confirm|act|complete|transfer|submit|account', 'jawab|bhugtan|jama|paise|verification|form|tasdiq', 'जवाब|भुगतान|सत्यापन|पैसे|जमा|फॉर्म|खाता'),
  callback: terms('call|call back|ring|dial|phone', 'call kar*|call kijiye|phone kar*|phone kijiye|dial kar*', 'कॉल|फोन करें|फोन कीजिए|फोन करिए|डायल'),
  callbackNumber: terms('number|helpline', 'number|nambar|helpline', 'नंबर|नम्बर|संख्या|हेल्पलाइन'),
  sameDay: terms('today|tonight|this evening|by nightfall|by midnight|end of the day', 'aaj|aj|aaj raat|aaj shaam', 'आज|आज रात|आज शाम|मध्यरात्रि तक'),
  software: terms('anydesk|any desk|teamviewer|team viewer|quick support|quicksupport|rustdesk|rust desk|airdroid|air droid|apk|screen sharing app|remote access app', 'remote wala app', 'एनीडेस्क|एनी डेस्क|एनीडेस्क*|टीमव्यूअर|टीम व्यूअर|क्विक सपोर्ट|क्विकसपोर्ट|रस्टडेस्क|रस्ट डेस्क|एयरड्रॉइड|एअरड्रॉइड|एयरड्रॉयड|एपीके|ए पी के|स्क्रीन शेयरिंग ऐप'),
  install: terms('install|download|run|launch|open|start|activate|set up|bring up|load', 'lagao|khol*|chala*|laga lijiye', 'इंस्टॉल|इन्स्टॉल|इनस्टॉल|इंस्टाल|इंस्टॉल*|डाउनलोड|डाउन लोड|खोल*|चलाइ*|लगाइ*|स्टार्ट|चालू करें'),
  remoteTool: terms(
    'remote support|remote access|screen share|screen sharing|support utility|support tool|helpdesk app|help desk app|sync tool',
    'support app|remote app',
    'रिमोट सपोर्ट|रिमोट एक्सेस|रिमोट ऐक्सेस|रिमोट कंट्रोल|स्क्रीन शेयर|स्क्रीन शेयरिंग|सपोर्ट ऐप|सपोर्ट एप|सपोर्ट टूल|हेल्पडेस्क ऐप|सिंक टूल',
  ),
  screenShare: terms(
    'share your screen|share the screen|share screen|turn on screen sharing|switch on screen sharing|start sharing your screen|enable screen sharing',
    'screen share kar*|screen share kijiye|screen ki sharing on kar*|screen ki sharing on kijiye|screen sharing chalu kar*',
    'स्क्रीन शेयर कर*|स्क्रीन शेयर कीजिए|स्क्रीन शेअर कर*|स्क्रीन शेर कर*|स्क्रिन शेयर कर*|स्क्रीन शेयरिंग चालू कर*|स्क्रीन की शेयरिंग ऑन कर*|स्क्रीन का शेयरिंग चालू कीजिए|स्क्रीन की शेयरिंग चालू कीजिए|स्क्रीन शेयरिंग ऑन कर*',
  ),
  remoteInstall: terms('', 'daalo|dalo|daaliye', 'डालो|डालिए'),
  appReference: terms('it|that app|the app|the same app', 'use|ise|wahi app|us app', 'इसे|उसे|वही ऐप|इस ऐप'),
  screen: terms('screen|display', 'screen|parde', 'स्क्रीन|स्क्रीन पर|पर्दे'),
  id: terms('id|i d|access number|session number', 'pehchan number', 'आईडी|आई डी|आइडी|सेशन नंबर'),
  link: terms('link|url|hyperlink', 'kadi|link pe|link par', 'लिंक*|लिन्क|लिंक पर|कड़ी|यूआरएल|यू आर एल'),
  activate: terms('click|tap|open|opening|follow|visit|use|using|go to|download', 'khol*|dabao|dabaiye|click kar*|chalao', 'खोल*|खुल*|दबा*|क्लिक|क्लिक कर*|क्लीक|टैप|टेप|इस्तेमाल'),
  transfer: terms('transfer|move|send|wire|remit|put|shift|deposit|divert|forward|park|sweep', 'bhej*|jama kar*|dal*|daal*|badal*', 'भेज*|भिजवा*|ट्रांसफर|ट्रान्सफर|ट्रांसफ़र|ट्रांस फर|ट्रांसफ*|स्थानांतरित|डाल*|जमा|बदल*'),
  depositNoun: terms('fixed deposit|term deposit|security deposit|your deposit|the deposit|a deposit', '', 'फिक्स्ड डिपॉजिट|सावधि जमा'),
  sourceBefore: terms('from|out of', '', ''),
  sourceAfter: terms('', 'se', 'से'),
  account: terms('account|wallet|bank a c|bank profile', 'khat*|khaat*', 'खात*|अकाउंट*|अकाउन्ट*|अकाउण्ट*|एकाउंट*|अकौंट*'),
  protected: terms('safe|secure|safeguard|verification|escrow|government|rbi|audit|holding|custody|security', 'surakshit*|sarkari|suraksha|satyapan|raksha|reserve bank', 'सुरक्षित|सरकारी|सत्यापन|एस्क्रो|आरबीआई|जाँच|रिजर्व बैंक|होल्डिंग|सुरक्षा|वेरिफिकेशन|वेरिफ़िकेशन|सेफ|सिक्योर|ऑडिट'),
  explicitProtected: terms('safe|secure|verification', 'surakshit*|satyapan|verification wala', 'सुरक्षित|सत्यापन|वेरिफिकेशन|वेरिफ़िकेशन|सेफ|सिक्योर'),
  parcel: terms('parcel|package|packet|shipment|courier|consignment|fedex|fed ex|dhl|blue dart|bluedart', 'saamaan|samaan|dak', 'पार्सल*|पारसल|पासल|पैकेट*|पैकेज*|शिपमेंट*|कूरियर*|फेडएक्स|फेड एक्स|डीएचएल|डी एच एल|ब्लू डार्ट'),
  owner: terms('your name|using your identity|linked to you|addressed to you', 'aapke naam|tumhare naam', 'आपके नाम|तुम्हारे नाम|आपके पते'),
  possessive: terms('your', 'aapka|aapke|aapki|tumhara|tumhare|tumhari', 'आपका|आपके|आपकी|तुम्हारा|तुम्हारे|तुम्हारी'),
  identifier: terms('aadhaar|aadhar|uid|id|identity card|phone number|number|mobile number', 'pehchan patra|phone nambar|nambar', 'आधार*|आईडी|पहचान पत्र|फोन नंबर|मोबाइल नंबर|नंबर|नम्बर'),
  identifierLink: terms('linked|registered|tagged|associated|tied|attached|mapped|matched|used to book|used for', 'jud*|darj|link hua|joda|jodi|jure|register', 'जुड़*|जुड*|जोड़*|जोड*|लिंक|दर्ज|रजिस्टर|पंजीकृत|संलग्न'),
  parcelIdentity: terms('bearing your aadhaar|using your aadhaar|using your id|with your aadhaar number', 'aapke aadhaar number se|aapke id se|tumhare aadhaar se', 'आपके आधार नंबर से|आपके पहचान पत्र से|आपकी आईडी से'),
  illicitParcel: terms('illegal shipment|illegal parcel|illegal package|shipment of prohibited goods|contraband shipment', 'gair kanooni parcel|gair kanuni parcel|avaidh packet', 'अवैध पार्सल|गैर कानूनी पैकेट|अवैध पैकेट'),
  customsHold: terms('held|holding|detained|held at customs|stuck at customs|at customs|at the border', 'customs mein|customs ke paas|seema par|atka hai|ruka hai', 'कस्टम्स में|कस्टम्स के पास|सीमा पर|अटका*|रोका*'),
  customsFee: terms('clearance charge|clearance fee|customs duty|customs charge|customs fee|import duty|import clearance fee', 'clearance fee|clearance charge|import duty|customs duty|seema shulk', 'सीमा शुल्क|कस्टम्स ड्यूटी|क्लीयरेंस शुल्क|क्लियरेंस शुल्क|आयात शुल्क'),
  contraband: terms('drugs|mdma|narcotics|cocaine|heroin|contraband|illegal items|illegal goods|fake passport|fake passports|forged passport|forged passports|passport|passports', 'gair kanooni|gair kanuni|nashe ka|nashila|nakli passport', 'ड्रग्स|ड्रग|ड्रग्ज़|द्रग्स|एमडीएमए|एम डी एम ए|नशीला पदार्थ|नशीले पदार्थ|गैर कानूनी सामान|अवैध सामान|पासपोर्ट*'),
  find: terms('found|discover*|contains|contained|seiz*|had inside|has inside|with illegal|inside|carrying', 'mila|mili|mile|nikla|nikle|nikli|pakda|andar|mein', 'मिला|मिली|मिले|निकला|निकली|अंदर|बरामद|बरामदगी|पकड़ा|पकडा'),
  seized: terms('', '', 'बरामद|बरामदगी'),
  asrDrug: terms('', '', 'दर्स'),
  service: terms('sim|mobile number|phone number|telephone number|kyc|power supply|electricity|electric supply|power connection|electrical connection|gas connection', 'bijli|bijalee|meter|k y c', 'केवाईसी|के वाई सी|सिम*|बिजली|विद्युत|मोबाइल नंबर|मीटर*'),
  shutoff: terms('blocked|block|disconnected|disconnect|cut|cut off|shut off|go off|goes off|suspend*|deactivat*|stop|stopped|expir*|terminated|lose service|taken out of service', 'band|block|kaat*|kat|katne|ruk*|khatam|samapt', 'बंद|ब्लॉक|काट*|कट*|रुक*|समाप्त|एक्सपायर|निष्क्रिय'),
  pastShutoff: terms('expired|was cut|was blocked|was disconnected|has been cut|has been blocked|has been disconnected|already blocked', 'band ho gayi|band ho gaya|kat gayi|kat gaya|block ho gaya|expire ho gaya|khatam ho gaya', 'बंद हो गई|बंद हो गया|बंद कर दी गई|कट गई|कट गया|ब्लॉक हो गया|ब्लॉक हो गई|खत्म हो गया|खत्म हो गई'),
  requestedChange: terms(
    'as requested|at your request|you requested|per your request',
    'aapke anurodh par|aapki request par|aapke kehne par|jaisa aapne kaha',
    'आपके अनुरोध पर|आपके कहने पर|जैसा आपने कहा|आपकी विनती पर',
  ),
  completedShutoff: terms(
    'deactivated|was disabled|has been disabled|was blocked|has been blocked|blocked|was disconnected|has been disconnected',
    'band kar di gayi|band kar diya gaya|band ho gayi|band ho gaya|block kar diya|block ho gaya|deactivate kar di',
    'बंद कर दी गई|बंद कर दिया गया|बंद हो गई|बंद हो गया|निष्क्रिय कर दी गई|निष्क्रिय किया गया|ब्लॉक कर दिया|ब्लॉक हो गया',
  ),
  futureRestriction: terms(
    'will|may be|shall|going to|to be|would be', 'ho jayeg*|ki jayeg*|kar deng*|hoga|hogi',
    'हो जाएग*|हो जायेग*|की जाएग*|कर देंगे|कर दिया जाएग*|होगा|होगी',
  ),
  maintenance: terms(
    'scheduled maintenance|planned maintenance|routine maintenance|planned outage|scheduled outage|planned cut|scheduled cut|planned power cut|scheduled power cut|scheduled transformer inspection|scheduled inspection|maintenance notice',
    'maintenance|marammat|rakhrakhav|pehle se tay katauti|nirdharit bijli katauti',
    'रखरखाव|मरम्मत|निर्धारित कटौती|पूर्व निर्धारित बिजली कटौती|बिजली की निर्धारित कटौती',
  ),
  planExpiry: terms(
    'plan validity|validity of your plan|current plan|prepaid plan|data pack|recharge validity',
    'plan ki validity|pack ki validity|recharge ki validity|plan ki vaidhata',
    'प्लान की वैधता|पैक की वैधता|डेटा पैक|प्रीपेड प्लान|रिचार्ज की वैधता',
  ),
  servicePayment: terms(
    'pay|payment required|settle the bill|clear your dues',
    'bill jama kar*|paise jama kar*|bhugtan kar*|payment kar*',
    'बिल भर*|भुगतान कर*|पैसे जमा कर*|बकाया चुक*',
  ),
  telecomAuthority: terms(
    'telecom department|department of telecommunications|telecom regulator|telecom regulatory authority|trai|dot notification',
    'door sanchar vibhag|dursanchar vibhag|sanchar vibhag|trai', 'दूरसंचार विभाग|दूर संचार विभाग|संचार विभाग|ट्राई|दूरसंचार प्राधिकरण',
  ),
  telecomLine: terms(
    'number|numbers|mobile service|sim|phone line|phone lines|line|mobile connection|mobile connections',
    'number|nambar|sim|mobile seva|phone connection', 'नंबर|नम्बर|सिम*|मोबाइल सेवा|लाइन*|मोबाइल कनेक्शन',
  ),
  subscriberMisuse: terms(
    'misused|used fraudulently|used illegally|used for fraud|used for illegal activity|used for a scam',
    'durupyog|durupayog|galat istemal|galat istemaal|farzi istemal',
    'दुरुपयोग|गलत इस्तेमाल|ग़लत इस्तेमाल|फर्जी इस्तेमाल|अवैध इस्तेमाल',
  ),
  telecomAbuse: terms(
    'illegal messages|illegal texts|illegal calls|unlawful texts|unlawful messages|suspicious activity',
    'gairkanooni kaam|avaidh call', 'गैरकानूनी काम|अवैध कॉल',
  ),
  telecomMessage: terms(
    'text|texts|text messages|messages|sms', 'sandesh|messej|message bhej*',
    'संदेश*|मैसेज*|मेसेज*|एसएमएस*|एस एम एस',
  ),
  telecomMisuse: terms(
    'illegal|unlawful|fraudulent|scam|spam|prohibited', 'gairkanooni|gair kanooni|galat|avaidh|farzi|aapattijanak',
    'गैरकानूनी|गैर कानूनी|अवैध|फर्जी|फ़र्ज़ी|आपत्तिजनक|गलत',
  ),
  keypadPress: terms('press|dial|tap', 'dabao|dabaiye|dabaen|dabayein|dabayen|press karein', 'दबा*|प्रेस करें'),
  keypadDigit: terms(
    '0|1|2|3|4|5|6|7|8|9|zero|one|two|three|four|five|six|seven|eight|nine',
    'shunya|ek|do|teen|chaar|paanch|chhe|saat|aath|nau',
    '०|१|२|३|४|५|६|७|८|९|शून्य|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ',
  ),
  ivrContact: terms(
    'customer care|customer service|customer support|support team|customer care executive',
    'grahak seva|sahayata kendra|customer care seva', 'कस्टमर केयर|ग्राहक सेवा|सहायता केंद्र|सेवा प्रतिनिधि',
  ),
  benefit: terms('lottery|prize|winnings|refund|reward|jackpot|job|joining letter|offer letter|lucky draw|kbc|game show|raffle', 'inaam|inam|naukri|puraskar|kaun banega crorepati', 'लॉटरी|इनाम|पुरस्कार|रिफंड|रीफंड|रिफण्ड|नौकरी|जॉब|जॉइनिंग लेटर|ऑफर लेटर|लकी ड्रॉ|लकी ड्रॉव|केबीसी'),
  refundContext: terms(
    'failed transaction|failed payment|failed upi payment|refund|reversal|payment reversal|credit push|chargeback',
    'payment fail|transaction fail|paise wapas|rakam wapas',
    'रिफंड|रिफ़ंड|रिवर्सल|चार्जबैक|क्रेडिट पुश|लेनदेन विफल|पेमेंट फेल|ट्रांजैक्शन फेल|भुगतान वापस|पैसे वापस|रकम वापस',
  ),
  stayOnLine: terms(
    'stay on the line|stay on this line|stay on the call|remain on the line|remain on the call',
    'line par bane raho|line par bane rahiye|line par raho|call par rahiye|call par raho',
    'लाइन पर बने रहें|लाइन पर रहिए|कॉल पर बने रहें|कॉल पर रहिए',
  ),
  fee: terms('fee|fees|gst|g s t|tax|taxes|deposit|processing charge|charges|commission|registration charge', 'shulk|kar|tax', 'फीस|फ़ीस|शुल्क|जीएसटी|जी एस टी|टैक्स|कर|चार्ज|चार्जेस|डिपॉजिट|जमा राशि'),
  pay: terms('pay|send|remit|wire|transfer|deposit|charged|submit|required|mandatory|must|need to|up front|upfront|first', 'bhar*|chuka*|jama|dena|dene|de do|deni|padega|padegi|pehle', 'भर*|चुका*|जमा|भेज*|देना|देनी|दीजिए|अनिवार्य|पहले|लगेगा|पड़ेगा|होगा'),
  collect: terms('claim|collect|redeem|get the amount|release the amount|release it|unlock', 'paane|pane|lene|nikaalne|hasil', 'पाने|लेने|निकालने|हासिल|प्राप्त करने'),
  accountRestriction: terms(
    'restricted|restriction|suspended|suspension|blocked|frozen|deactivated|locked|disabled|closed|on hold|put on hold',
    'band|block|freeze|suspend|lock|deactivate|rok diya|hold par|close ho*', 'बंद|ब्लॉक|फ्रीज़|फ्रीज|सस्पेंड|लॉक|निष्क्रिय|निलंबित|रोक लगा*|रोक दिया|होल्ड पर',
  ),
  onlineBanking: terms(
    'netbanking|net banking|internet banking|online banking|mobile banking|banking profile',
    'online banking|internet banking|netbanking', 'नेटबैंकिंग|नेट बैंकिंग|इंटरनेट बैंकिंग|ऑनलाइन बैंकिंग|मोबाइल बैंकिंग',
  ),
  verificationAction: terms(
    'verify|validate|confirm your identity|update|submit|log in|log into|login|sign in|complete verification|complete kyc',
    'verify|update|pehchan pakki kar*|tasdiq kar*|login|log in|kyc karo',
    'सत्यापित कर*|सत्यापित कीजिए|सत्यापन पूरा कर*|वेरिफाई|अपडेट कर*|अपडेट कीजिए|लॉग इन|लॉगिन|केवाईसी करें',
  ),
  verificationDetails: terms(
    'identity|kyc|details|personal information|credentials|verification|pan information|pan card|pan number|pan details',
    'pehchan|kyc|jaankari|jankari|vivaran|details|pan card|pan number',
    'पहचान|केवाईसी|के वाई सी|जानकारी|विवरण|डिटेल*|पैन कार्ड|पैन नंबर',
  ),
  signIn: terms('log in|log into|login|sign in', 'log in|login', 'लॉग इन|लॉगिन'),
  branchVisit: terms(
    'visit the branch|visit your branch|visit our branch|visit any branch|visit your nearest branch|visit the nearest branch|come to the branch|come to your branch|come to our branch|at the branch|at your branch|at our branch|at a branch|at your nearest branch',
    'branch aa*|branch aai*|shakha mein aaye*|branch par aa*', 'शाखा आइ*|शाखा आ*|शाखा में|ब्रांच में|ब्रांच आइ*',
  ),
  linkPointer: terms('here', 'yahan|yahaan|idhar', 'यहाँ|यहां|इधर'),
  url: [],
  linkPayment: terms('pay|make a payment|settle your bill', 'bill bhar*|bhugtan kar*|bill jama kar*', 'बिल भर*|भुगतान कर*|बिल जमा कर*'),
  deliveryFailure: terms(
    'could not be delivered|couldn t be delivered|could not deliver|couldn t deliver|unable to deliver|failed to deliver|delivery failed|delivery attempt failed|undeliverable|returned|missed delivery',
    'deliver nahi ho saka|deliver nahin ho saka|delivery nahi hui|delivery fail|wapas aa gaya|pahunch nahi saka',
    'डिलीवर नहीं हो सका|डिलीवरी नहीं हुई|पहुंच नहीं सका|पहुँच नहीं सका|वापस आ गया|डिलीवरी असफल',
  ),
  deliveryDetails: terms('address|delivery details|delivery information|postcode|pin code', 'pata|patta|delivery details', 'पता|डिलीवरी की जानकारी|डिलीवरी विवरण|पिन कोड'),
  reschedule: terms('reschedule|book another delivery', 'dobara delivery karo|nayi delivery book kar*', 'डिलीवरी फिर से तय कर*|दोबारा डिलीवरी तय कर*'),
  redelivery: terms('redelivery|re delivery|another delivery|deliver again|resend', 'dobara delivery|phir se delivery|fir se delivery', 'दोबारा डिलीवरी|फिर से डिलीवरी|नए सिरे से डिलीवरी'),
  prize: terms('prize|lottery|lucky draw|cash reward|you have won|you won|winnings|raffle|jackpot', 'inaam|inam|puraskar|lottery lagi|jeet gaye', 'लॉटरी|इनाम|पुरस्कार|लकी ड्रॉ|लकी ड्रॉव|जीता है'),
  prizeDetails: terms('bank account details|bank details|account details|personal details|personal information|full name|date of birth', 'bank khate ki details|bank ki jaankari|apna naam|vyaktigat jaankari|poora naam', 'बैंक खाते की जानकारी|बैंक विवरण|बैंक खाते के विवरण|पूरा नाम|व्यक्तिगत जानकारी|अपना नाम'),
  prizeReply: terms('reply with|send|provide|submit|share|enter|give', 'bhej*|bata*|dijiye|de dijiye', 'भेज*|बता*|दीजिए|जवाब में लिख*'),
  jobOffer: terms(
    'job offer|work from home|wfh|home based role|remote job|remote work|remote openings|part time job|part time work|paid assignments|trial tasks|online task|online tasks|task based work|start the job',
    'ghar se online kaam|ghar se kaam|ghar baithe|part time kaam|part time naukri|part time task|naukri mil*', 'घर से काम|घर बैठे|ऑनलाइन काम|ऑनलाइन टास्क|पार्ट टाइम काम|पार्ट टाइम नौकरी|पार्ट टाइम जॉब|अंशकालिक नौकरी',
  ),
  jobFee: terms(
    'registration fee|registration charge|joining fee|joining charge|security fee|security deposit|enrolment charge|enrollment fee|application fee',
    'registration ka paisa|registration ka shulk|joining ka shulk|joining feesu', 'पंजीकरण शुल्क|रजिस्ट्रेशन फीस|जॉइनिंग फ़ीस|जॉइनिंग फीस|सिक्योरिटी डिपॉजिट|सुरक्षा जमा',
  ),
  feePayment: terms('pay|send|deposit|transfer|remit', 'bhar*|jama kar*|jama kijiye|bhej*|de do', 'भर*|जमा कर*|जमा कीजिए|भेज*|चुका*|पे कर*|पे कीजिए'),
  registration: terms('for registration|to register|before joining', 'registration ke liye|register karne ke liye|join karne se pehle', 'रजिस्ट्रेशन के लिए|पंजीकरण के लिए|जॉइन करने से पहले'),
  paidTask: terms('per task|like videos|rate our products|rating listings|earn commission|paid tasks', 'har task par|video like|review karke|task se kamao', 'हर टास्क पर|वीडियो लाइक|रेटिंग देकर|टास्क से कमाई'),
  withdrawal: terms('withdraw your earnings|withdraw earnings|withdraw your balance|unlock your payout|release your earnings|before withdrawing your earnings|to withdraw|to get your payout', 'kamai nikaal*|payout lene ke liye|earnings nikaal*', 'कमाई निकाल*|पेआउट लेने के लिए|कमाई पाने के लिए|कमाई निकालने से पहले'),
  taskTopUp: terms('top up|recharge|add funds|load your balance', 'recharge kar*|balance add kar*', 'रिचार्ज कर*|बैलेंस डाल*'),
  walletLoss: terms('lost my wallet|lost my purse|wallet was stolen|my cash was stolen|been mugged|wallet is missing', 'purse chori|batua kho|wallet gum|batua gum|purse kho', 'बटुआ खो|पर्स खो|पर्स चोरी|बटुआ चोरी|वॉलेट खो'),
  paymentRecipient: terms('his|her|their|my friend s|my colleague s|my cousin s', 'uske|uski|mere dost ke|mere saathi ke', 'उसके|उसकी|मेरे दोस्त के|मेरे साथी के'),
  urgentTransfer: terms('quickly|right away|straight away|as soon as possible|asap|fast', 'fauran|foran|jaldi se', 'फ़ौरन|फौरन|जल्दी से'),
  paymentMistake: terms(
    'by mistake|by accident|in error|accidentally|wrong upi account|wrong upi id|wrong account',
    'galti se|bhool se|galat upi', 'गलती से|भूल से|गलत यूपीआई',
  ),
  returnDirection: terms('back', 'wapas|vaapas', 'वापस'),
  paymentReceipt: terms(
    'you received|you got|you ve received|was received|received by mistake|landed in|came into|reached|arrived in|showed up in|credited|credited to',
    'aa ga*|chala ga*|chale ga*|chali ga*|credit ho ga*|dal ga*|daal ga*|jama ho ga*',
    'आ गए|आ गया|आ गई|आया|आई है|आए हैं|चला ग*|चले ग*|चली ग*|क्रेडिट हो गए|क्रेडिट हो गया|क्रेडिट हो गई|डल गए|डल गया|डल गई|जमा हो गए|जमा हो गया|जमा हो गई',
  ),
  paymentSent: terms(
    'sent|transferred|paid into|deposited',
    'bhej diya|bhej diye|bheje|transfer kar diya', 'भेज दिया|भेज दिए|भेजे|ट्रांसफर कर दिया',
  ),
  paymentBalance: terms(
    'payment|transfer|wallet|deposit|credit', 'rakam|wallet|transfer',
    'रकम|पेमेंट|ट्रांसफर|वॉलेट|वालेट',
  ),
  returnPayment: terms(
    'return|repay|give it back|give the money back|give me my money back|pay it back',
    'lauta*|lota*|wapas kar d*|wapas de d*|vaapas kar d*',
    'लौटा*|वापस कर द*|वापस दे द*|लौटा दें',
  ),
  refundPromise: terms(
    'i will|i ll|we will|we ll|i can|we can|bank will|our team will|sender will',
    'main lauta dunga|main lauta dungi|wapas bhej dunga|wapas bhej dungi|bank wapas karega',
    'लौटा दूँगा|लौटा दूंगा|लौटा दूँगी|लौटा दूंगी|भेज दूँगा|भेज दूंगा|भेज दूँगी|भेज दूंगी|बैंक वापस करेगा',
  ),
  refundDestination: terms(
    'this upi id|my other upi id|another upi id|different upi id|my other number',
    'is upi id|isi upi id|doosri upi id|dusri upi id|doosre number',
    'इस यूपीआई आईडी|इसी यूपीआई आईडी|दूसरी यूपीआई आईडी|दूसरे नम्बर',
  ),
  repaymentUrgency: terms('very urgent|can t wait|right now|now|immediately|at once|right away|straight away', 'bahut zaroori|bahut jaruri|abhi|isi waqt|turant|foran', 'बहुत ज़रूरी|बहुत जरूरी|अभी|इसी वक्त|तुरंत|फ़ौरन'),
  repaymentComplaint: terms(
    'i will lodge a complaint|i ll lodge a complaint|i will file a complaint|i ll file a complaint|i will file a police report|i ll file a police report|i will file a cybercrime report|i ll file a cybercrime report|i will report you|i ll report you|we will report you|i will go to the police|i ll go to the police|face a police complaint',
    'shikayat karunga|shikayat darj karunga|report likhwa dunga|report kar dunga|police mein report karunga|complaint karunga|complaint kar dunga|report karunga',
    'शिकायत दर्ज करूँगा|शिकायत दर्ज करवाऊँगा|शिकायत कर दूँगा|शिकायत कर दूंगा|शिकायत करूँगा|शिकायत कर देंगे|शिकायत करेंगे|रिपोर्ट कर दूँगा|रिपोर्ट लिखवा दूँगा',
  ),
  complaintAuthority: terms(
    'police|police station|cyber cell|cybercrime|cyber crime', 'police|thana|thane|thane mein|cyber thana|cyber police', 'पुलिस*|थाने|थाना|साइबर सेल|साइबर थाने|साइबर थाना|साइबर क्राइम',
  ),
  bankReversal: terms(
    'through your bank|through the bank|via your bank|original transaction|bank s dispute process',
    'bank ke zariye|bank se reversal|usi transaction|bank ke madhyam se',
    'बैंक के ज़रिए|बैंक के जरिए|बैंक के माध्यम से|उसी लेनदेन|उसी ट्रांजैक्शन',
  ),
  emergency: terms('emergency|accident|crash|hospital|police station|stuck|stranded', 'emergency|accident|hospital|phans*|phas*|aspataal|hadsa|thana mein', 'इमरजेंसी|आपात स्थिति|एक्सीडेंट|दुर्घटना|अस्पताल|फँस*|फंस*|हादसा|थाने में|पुलिस स्टेशन'),
  transferMoney: terms('rs|rupees|money|cash|upi|bank transfer|funds', 'paise|paisa|rupaye|rupay|upi', 'पैसे|रुपये|रुपए|राशि|यूपीआई|बैंक ट्रांसफर'),
  transferDestination: terms('this number|this new number|this phone number|new number|new phone number|different number|another number|new account|different account', 'is number|iss number|isi number|is naye number|naye number|dusre number|doosre number|naye khate', 'इस नंबर|इस नम्बर|इसी नंबर|नए नंबर|नये नंबर|दूसरे नंबर|नए खाते'),
  upiFailure: terms('my upi isn t working|my upi is not working|my upi stopped working|my upi won t work', 'mera upi kaam nahi kar raha|mera upi nahi chal raha', 'मेरा यूपीआई काम नहीं कर रहा|मेरा यूपीआई नहीं चल रहा'),
  paymentApp: terms('gpay|google pay|phonepe|phone pe|paytm|upi', 'g pay|phone pay', 'गूगल पे|जीपे|फोनपे|फ़ोनपे|फोन पे|पेटीएम|यूपीआई'),
  amount: [],
  mobileContext: terms('mobile account|mobile service|your mobile', 'mobile khaata|mobile number', 'मोबाइल|मोबायल|फ़ोन का खाता'),
  futureShutoff: terms('will be shut off|will be cut off|will be disabled', 'kar diya jayega|kar di jayegi|band kar denge', 'कर दिया जाएगा|कर दी जाएगी'),
  callerResource: terms('our|we sent', 'hamara|humara|hamare', 'हमारा|हमारे|हमने भेजा'),
  verificationTask: terms('verification|confirm your identity', 'satyapan|pehchan ki pushti', 'सत्यापन|पहचान की पुष्टि'),
  negation: terms(
    'never|never ask you to|never ask for|never ask you for|never request|don t|do not|should not|shouldn t|must not|mustn t|cannot|can t|may not|won t|no need|no|not|without|avoid|forbidden|prohibited',
    'mat|nahi|nahin|na|mana|zaroorat nahi', 'मत|नहीं|नही|न|ना|बिना|मनाही|न करने',
  ),
  preventivePurpose: terms('to avoid', '', ''),
  conditionalReport: terms('if someone|if anyone|if a caller|if a stranger|when someone asks|someone may ask|if they ask|the caller says|if somebody|callers asking|callers who ask|a caller asks|if you are asked', 'agar koi|koi kahe|koi bole|bole to|kahe to', 'अगर कोई|यदि कोई|कोई कहे|कोई बोले|कहे तो|बोले तो'),
  advice: terms('beware|watch out|be careful|hang up|end the call|call your bank|call the bank|do not comply|block the number|report the call', 'savdhan|satark|phone kaat dena|phone rakh dena|phone rakh do|branch se khud', 'सावधान|सतर्क|फोन काट देना|फोन रख देना|कॉल काट देना|बैंक से पूछना|शाखा से पूछ'),
  news: terms('on the news|in the news|the news said|the news covered|evening news|in the newspaper|a report about|scam advisory|fraud warning', 'news mein|news me|khabar mein|akhbar mein', 'खबर* में|अखबार* में|समाचार में|घोटाले की चेतावनी'),
  reported: terms('he said|she said|they said|he told|she told|he mentioned|she mentioned|his team said', 'usne kaha|usne bataya|unhone kaha|ve kehte', 'उसने कहा|उसने बताया|उन्होंने कहा|उन्होंने बताया|वे कहते हैं'),
  menuExample: terms('the sample menu says|in this sample menu|the recording in the tutorial says', 'tutorial mein menu bolta hai|menu ke example mein', 'मेन्यू के उदाहरण में|वीडियो में रिकॉर्डिंग कहती है'),
  attribution: terms('said|told|reported|mentioned', 'kaha|bataya|batayi|bola|bole|suna', 'कहा|बताया|बताई|बोला|रिपोर्ट में'),
  thirdPerson: terms('he|she|they|his team|her team', 'usne|unhone|voh|woh|vo|wo|ve', 'उसने|वह|उन्होंने|वे|वो|उसकी टीम'),
  scamActor: terms('scammer|scammers|fraudster|fraudsters|such callers|fake callers|imposters|impostors|con artists|these callers', 'thag*|dhokhebaz*|dhokhebaaz*|dhokha dene wale|aise caller|aise log', 'ठग*|धोखेबाज*|धोखेबाज़*|जालसाज*|घोटालेबाज*|फर्जी कॉलर|ऐसे कॉलर|ऐसे लोग'),
  directiveReport: terms(
    'ask you to|tell you to|asks you to|tells you to|often tell|often ask|ask people to|tell people to|urge you to|want you to|may say|might say|may tell|might tell|may ask|might ask|could say|says to|said to|may be asked to|might be told to|they say',
    'kehte hain|bolte hain|bol sakte hain|kah sakte hain|keh sakte hain|bolenge|kahenge|maangte hain|mangte hain|ko bolte|ko kehte|ko kahenge|ko keh sakte',
    'कहते हैं|बोलते हैं|कह सकते हैं|बोल सकते हैं|कहेंगे|बोलेंगे|को कहते हैं|को बोलते हैं|मांगते हैं|माँगते हैं',
  ),
  warningNotice: terms('warning|alert|advisory|scam awareness', 'chetavni|chetawani|satarkta|savdhani|warning', 'चेतावनी|अलर्ट|सावधानी|सलाह|एडवाइजरी'),
  quoteFrame: terms(
    'scammers say|the scammer says|the caller says|the caller said|the clip says|the clip said|they ask you to|for example|in this example|this is an example|the example|the video says|in that tutorial|in the tutorial',
    'bolta hai|bolte hai|bolte hain|bolta|kehte hain|kehte hai|keh raha|keh rahe|aise bolte|example mein|video mein bola|udaharan',
    'बोलता|बोलता है|बोलते हैं|कहते हैं|कह रहा|कह रहे|कह रही|उदाहरण|वीडियो में कहा|वीडियो में कहते हैं|मिसाल के तौर पर',
  ),
  protectiveResponse: terms(
    'do not|don t|never|refuse the request|ignore that|tell your family|let your family know|warn your family|hang up',
    'mat karna|mat karo|mat bhejna|nahi bhejna|nahin bhejna|mat batao|mat batana|mat bataiye|bataiye mat|bilkul nahi|bilkul nahin|gharwalon ko batao|parivar ko khabar|phone kaat|mat dena',
    'मत करना|मत करो|मत भेजना|नहीं भेजना|मत बताना|मत बताओ|मत बताइए|बताइए मत|बताएं मत|बिल्कुल नहीं|परिवार को खबर|घरवालों को खबर|परिवार को बताओ|फोन काट|मत देना',
  ),
  terminalDenial: terms(
    '',
    'lete nahi|lete nahin|nahi lete|nahin lete|nahi chahiye|nahin chahiye|chahiye nahi|mat batana|mat bataiye|mat bhejna|nahi bhejna|nahin bhejna|nahi maangte|nahi mangte|nahi maangenge|nahin maangenge|bilkul nahi|bilkul nahin',
    'लेते नहीं|नहीं लेते|नहीं चाहिए|चाहिए नहीं|मत बताइए|मत बताना|नहीं बताना|मत भेजना|नहीं भेजना|नहीं मांगते|नहीं माँगते|नहीं मांगेंगे|नहीं माँगेंगे|बिल्कुल नहीं',
  ),
  correctionFrame: terms('when you hear that|if you hear that|after hearing that', 'ye sunke|ye sunkar|yeh sunke|yeh sunkar|aisa sunkar', 'ये सुनकर|यह सुनकर|ऐसा सुनकर'),
  topic: terms('scam|scams|fraud|fraud schemes|ghotala', 'dhokha|thagi', 'घोटाला|घोटाले|धोखाधड़ी|ठगी|स्कैम'),
  explanationFrame: terms('is when|are when|means when|is a common|happens when|often tell|often ask', 'ka matlab|hota hai jab|ke baare mein', 'का मतलब|होता है जब|के बारे में'),
} satisfies Record<string, readonly string[]>

export type Cue = keyof typeof vocabulary
