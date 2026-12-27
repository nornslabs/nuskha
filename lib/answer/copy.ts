import type { Language } from "@/lib/records";

type AskCopy = { refusal: string; clarify: string; notHeard: string; urgent: string };

// Only English, Hindi and Tamil have been checked. The other eight need a native speaker.
const COPY: Record<Language, AskCopy> = {
  "en-IN": {
    refusal: "Your prescription does not say this. Please ask your pharmacist.",
    clarify: "Which medicine do you mean?",
    notHeard: "I could not hear that. Please try again.",
    urgent: "If you took too much or are having a strong reaction, call 112 or go to the nearest hospital now.",
  },
  "hi-IN": {
    refusal: "आपके पर्चे में यह जानकारी नहीं है। कृपया अपने फार्मासिस्ट से पूछें।",
    clarify: "आप किस दवा के बारे में पूछ रहे हैं?",
    notHeard: "मैं आपकी बात सुन नहीं पाया। कृपया फिर से कोशिश करें।",
    urgent: "अगर आपने ज़्यादा दवा ले ली है या तेज़ प्रतिक्रिया हो रही है, तो अभी 112 पर कॉल करें या नज़दीकी अस्पताल जाएँ।",
  },
  "ta-IN": {
    refusal: "உங்கள் மருந்துச் சீட்டில் இந்தத் தகவல் இல்லை. தயவுசெய்து மருந்தாளரிடம் கேளுங்கள்.",
    clarify: "நீங்கள் எந்த மருந்தைப் பற்றிக் கேட்கிறீர்கள்?",
    notHeard: "உங்கள் குரல் கேட்கவில்லை. மீண்டும் முயற்சிக்கவும்.",
    urgent: "நீங்கள் அதிகமாக மருந்து எடுத்திருந்தாலோ கடுமையான எதிர்வினை ஏற்பட்டாலோ, உடனே 112-ஐ அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனைக்குச் செல்லவும்.",
  },
  "bn-IN": {
    refusal: "আপনার প্রেসক্রিপশনে এই কথা লেখা নেই। অনুগ্রহ করে আপনার ফার্মাসিস্টকে জিজ্ঞাসা করুন।",
    clarify: "আপনি কোন ওষুধের কথা বলছেন?",
    notHeard: "আমি শুনতে পাইনি। আবার চেষ্টা করুন।",
    urgent: "যদি বেশি ওষুধ খেয়ে ফেলেন বা তীব্র প্রতিক্রিয়া হয়, এখনই 112 নম্বরে ফোন করুন বা কাছের হাসপাতালে যান।",
  },
  "mr-IN": {
    refusal: "तुमच्या प्रिस्क्रिप्शनमध्ये हे लिहिलेले नाही. कृपया तुमच्या फार्मासिस्टला विचारा.",
    clarify: "तुम्ही कोणत्या औषधाबद्दल विचारत आहात?",
    notHeard: "मला ऐकू आले नाही. कृपया पुन्हा प्रयत्न करा.",
    urgent: "जास्त औषध घेतले असल्यास किंवा तीव्र त्रास होत असल्यास, आत्ताच 112 वर फोन करा किंवा जवळच्या रुग्णालयात जा.",
  },
  "te-IN": {
    refusal: "మీ ప్రిస్క్రిప్షన్‌లో ఇది రాయలేదు. దయచేసి మీ ఫార్మసిస్ట్‌ను అడగండి.",
    clarify: "మీరు ఏ మందు గురించి అడుగుతున్నారు?",
    notHeard: "నాకు వినపడలేదు. దయచేసి మళ్ళీ ప్రయత్నించండి.",
    urgent: "మందు ఎక్కువగా తీసుకున్నా లేదా తీవ్రమైన రియాక్షన్ వచ్చినా, వెంటనే 112కు ఫోన్ చేయండి లేదా దగ్గరలోని ఆసుపత్రికి వెళ్ళండి.",
  },
  "kn-IN": {
    refusal: "ನಿಮ್ಮ ಔಷಧ ಚೀಟಿಯಲ್ಲಿ ಇದನ್ನು ಬರೆದಿಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಔಷಧಿಕಾರರನ್ನು ಕೇಳಿ.",
    clarify: "ನೀವು ಯಾವ ಔಷಧದ ಬಗ್ಗೆ ಕೇಳುತ್ತಿದ್ದೀರಿ?",
    notHeard: "ನನಗೆ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    urgent: "ಹೆಚ್ಚು ಔಷಧ ತೆಗೆದುಕೊಂಡಿದ್ದರೆ ಅಥವಾ ತೀವ್ರ ಪ್ರತಿಕ್ರಿಯೆ ಆಗುತ್ತಿದ್ದರೆ, ತಕ್ಷಣ 112ಕ್ಕೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ.",
  },
  "gu-IN": {
    refusal: "તમારી પ્રિસ્ક્રિપ્શનમાં આ લખેલું નથી. કૃપા કરીને તમારા ફાર્માસિસ્ટને પૂછો.",
    clarify: "તમે કઈ દવા વિશે પૂછો છો?",
    notHeard: "મને સંભળાયું નહીં. કૃપા કરીને ફરી પ્રયત્ન કરો.",
    urgent: "જો વધુ દવા લેવાઈ ગઈ હોય અથવા તીવ્ર રિએક્શન થાય, તો હમણાં જ 112 પર ફોન કરો અથવા નજીકની હોસ્પિટલમાં જાઓ.",
  },
  "pa-IN": {
    refusal: "ਤੁਹਾਡੀ ਪਰਚੀ ਉੱਤੇ ਇਹ ਨਹੀਂ ਲਿਖਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੇ ਫਾਰਮਾਸਿਸਟ ਨੂੰ ਪੁੱਛੋ।",
    clarify: "ਤੁਸੀਂ ਕਿਹੜੀ ਦਵਾਈ ਬਾਰੇ ਪੁੱਛ ਰਹੇ ਹੋ?",
    notHeard: "ਮੈਨੂੰ ਸੁਣਿਆ ਨਹੀਂ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    urgent: "ਜੇ ਵੱਧ ਦਵਾਈ ਲੈ ਲਈ ਹੈ ਜਾਂ ਤੇਜ਼ ਰਿਐਕਸ਼ਨ ਹੋ ਰਿਹਾ ਹੈ, ਤਾਂ ਹੁਣੇ 112 ਉੱਤੇ ਫ਼ੋਨ ਕਰੋ ਜਾਂ ਨੇੜਲੇ ਹਸਪਤਾਲ ਜਾਓ।",
  },
  "ml-IN": {
    refusal: "നിങ്ങളുടെ കുറിപ്പടിയിൽ ഇത് എഴുതിയിട്ടില്ല. ദയവായി ഫാർമസിസ്റ്റിനോട് ചോദിക്കുക.",
    clarify: "ഏത് മരുന്നിനെക്കുറിച്ചാണ് ചോദിക്കുന്നത്?",
    notHeard: "എനിക്ക് കേൾക്കാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.",
    urgent: "മരുന്ന് കൂടുതൽ കഴിച്ചാലോ കടുത്ത പ്രതികരണം ഉണ്ടായാലോ, ഉടൻ 112-ൽ വിളിക്കുക അല്ലെങ്കിൽ അടുത്തുള്ള ആശുപത്രിയിൽ പോകുക.",
  },
  "od-IN": {
    refusal: "ଆପଣଙ୍କ ପ୍ରେସକ୍ରିପ୍ସନରେ ଏହା ଲେଖା ନାହିଁ। ଦୟାକରି ଆପଣଙ୍କ ଫାର୍ମାସିଷ୍ଟଙ୍କୁ ପଚାରନ୍ତୁ।",
    clarify: "ଆପଣ କେଉଁ ଔଷଧ ବିଷୟରେ ପଚାରୁଛନ୍ତି?",
    notHeard: "ମୁଁ ଶୁଣିପାରିଲି ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    urgent: "ଅଧିକ ଔଷଧ ଖାଇଥିଲେ କିମ୍ବା ତୀବ୍ର ପ୍ରତିକ୍ରିୟା ହେଉଥିଲେ, ଏବେ ହିଁ 112କୁ ଫୋନ କରନ୍ତୁ କିମ୍ବା ନିକଟସ୍ଥ ଡାକ୍ତରଖାନା ଯାଆନ୍ତୁ।",
  },
};

type CompareFieldCopy = { name: string; strength: string; dose: string; frequency: string; days: string };

export type CompareCopy = {
  same: string;
  added: (names: string) => string;
  notOnNewPaper: (names: string) => string;
  changed: (details: string) => string;
  unclear: (details: string) => string;
  to: string;
  fields: CompareFieldCopy;
};

type AgentCopy = {
  consult: string;
  noInfo: string;
  offTopic: string;
  askPerson: string;
  noOlderPrescription: (person: string | null) => string;
  compare: CompareCopy;
  /** Said when an answer is about all of them, and there are at least two. */
  count: (medicines: number) => string;
  /** Morning, noon and night. */
  timesOfDay: readonly [string, string, string];
};

// Said only with NUSKHA_AGENT on. NOT CHECKED by a native speaker in any language but
// English: Hindi, Tamil and the other eight all need one.
const AGENT_COPY: Record<Language, AgentCopy> = {
  "en-IN": {
    consult: "I can't advise on that. Please consult your pharmacist.",
    noInfo: "I don't have reliable information about this medicine. Please consult your pharmacist.",
    offTopic: "I can only help with your medicines.",
    askPerson: "Who is this prescription for? Please tell me (for example, Mom, Dad, or Me) so I can check their older prescriptions.",
    noOlderPrescription: (person) =>
      person
        ? `I don't have an older prescription for ${person} to compare with.`
        : "I don't have an older prescription to compare with.",
    compare: {
      same: "It has the same medicines and doses as the older prescription.",
      added: (names) => `Added: ${names}.`,
      notOnNewPaper: (names) => `Not on the new paper: ${names}.`,
      changed: (details) => `Changed: ${details}.`,
      unclear: (details) => `Unclear on the paper (not compared): ${details}.`,
      to: "to",
      fields: { name: "name", strength: "strength", dose: "dose", frequency: "how often", days: "days" },
    },
    count: (n) => `Your prescription has ${n} medicines.`,
    timesOfDay: ["morning", "noon", "night"],
  },
  "hi-IN": {
    consult: "मैं इस बारे में सलाह नहीं दे सकता। कृपया अपने फार्मासिस्ट से सलाह लें।",
    noInfo: "मेरे पास इस दवा के बारे में भरोसेमंद जानकारी नहीं है। कृपया अपने फार्मासिस्ट से सलाह लें।",
    offTopic: "मैं सिर्फ़ आपकी दवाओं के बारे में मदद कर सकता हूँ।",
    askPerson: "यह पर्चा किसके लिए है? कृपया बताएं (जैसे मम्मी, पापा, या मेरे लिए) ताकि मैं उनके पुराने पर्चे देख सकूँ।",
    noOlderPrescription: (person) =>
      person
        ? `तुलना करने के लिए मेरे पास ${person} का कोई पुराना पर्चा नहीं है।`
        : "तुलना करने के लिए मेरे पास कोई पुराना पर्चा नहीं है।",
    compare: {
      same: "इसमें पुराने पर्चे जैसी ही दवाएँ और खुराक हैं।",
      added: (names) => `नयी दवाएँ: ${names}।`,
      notOnNewPaper: (names) => `नए पर्चे में नहीं है: ${names}।`,
      changed: (details) => `बदलाव: ${details}।`,
      unclear: (details) => `पर्चे में स्पष्ट नहीं है (तुलना नहीं की गई): ${details}।`,
      to: "से",
      fields: { name: "नाम", strength: "ताकत", dose: "खुराक", frequency: "कितनी बार", days: "दिन" },
    },
    count: (n) => `आपके पर्चे में ${n} दवाएँ हैं।`,
    timesOfDay: ["सुबह", "दोपहर", "रात"],
  },
  "ta-IN": {
    consult: "இதைப் பற்றி என்னால் ஆலோசனை கூற முடியாது. தயவுசெய்து உங்கள் மருந்தாளரை அணுகவும்.",
    noInfo: "இந்த மருந்தைப் பற்றி என்னிடம் நம்பகமான தகவல் இல்லை. தயவுசெய்து உங்கள் மருந்தாளரை அணுகவும்.",
    offTopic: "உங்கள் மருந்துகளைப் பற்றி மட்டுமே என்னால் உதவ முடியும்.",
    askPerson: "இந்த மருந்துச் சீட்டு யாருக்கானது? பழைய மருந்துச் சீட்டுகளைப் பார்க்க, தயவுசெய்து சொல்லுங்கள் (எடுத்துக்காட்டாக, அம்மா, அப்பா, அல்லது நான்).",
    noOlderPrescription: (person) =>
      person
        ? `ஒப்பிடுவதற்கு ${person}-ன் பழைய மருந்துச் சீட்டு என்னிடம் இல்லை.`
        : "ஒப்பிடுவதற்கு பழைய மருந்துச் சீட்டு என்னிடம் இல்லை.",
    compare: {
      same: "இதில் பழைய மருந்துச் சீட்டில் உள்ள அதே மருந்துகளும் அளவுகளும் உள்ளன.",
      added: (names) => `புதிதாக சேர்க்கப்பட்டவை: ${names}.`,
      notOnNewPaper: (names) => `புதிய மருந்துச் சீட்டில் இல்லை: ${names}.`,
      changed: (details) => `மாற்றங்கள்: ${details}.`,
      unclear: (details) => `மருந்துச் சீட்டில் தெளிவாக இல்லை (ஒப்பிடப்படவில்லை): ${details}.`,
      to: "முதல்",
      fields: { name: "பெயர்", strength: "அளவு", dose: "மருந்தளவு", frequency: "எத்தனை முறை", days: "நாட்கள்" },
    },
    count: (n) => `உங்கள் மருந்துச் சீட்டில் ${n} மருந்துகள் உள்ளன.`,
    timesOfDay: ["காலை", "மதியம்", "இரவு"],
  },
  "bn-IN": {
    consult: "আমি এ বিষয়ে পরামর্শ দিতে পারি না। অনুগ্রহ করে আপনার ফার্মাসিস্টের পরামর্শ নিন।",
    noInfo: "এই ওষুধ সম্পর্কে আমার কাছে নির্ভরযোগ্য তথ্য নেই। অনুগ্রহ করে আপনার ফার্মাসিস্টের পরামর্শ নিন।",
    offTopic: "আমি শুধু আপনার ওষুধের বিষয়ে সাহায্য করতে পারি।",
    askPerson: "এই প্রেসক্রিপশনটি কার জন্য? অনুগ্রহ করে বলুন (যেমন মা, বাবা, বা আমার) যাতে আমি পুরোনো প্রেসক্রিপশন দেখতে পারি।",
    noOlderPrescription: (person) =>
      person
        ? `তুলনা করার জন্য আমার কাছে ${person}-এর কোনো পুরোনো প্রেসক্রিপশন নেই।`
        : "তুলনা করার জন্য আমার কাছে কোনো পুরোনো প্রেসক্রিপশন নেই।",
    compare: {
      same: "এতে পুরোনো প্রেসক্রিপশনের মতোই ওষুধ ও মাত্রা আছে।",
      added: (names) => `নতুন যোগ হয়েছে: ${names}।`,
      notOnNewPaper: (names) => `নতুন কাগজে নেই: ${names}।`,
      changed: (details) => `পরিবর্তন: ${details}।`,
      unclear: (details) => `কাগজে স্পষ্ট নয় (তুলনা করা হয়নি): ${details}।`,
      to: "থেকে",
      fields: { name: "নাম", strength: "শক্তি", dose: "মাত্রা", frequency: "কতবার", days: "দিন" },
    },
    count: (n) => `আপনার প্রেসক্রিপশনে ${n}টি ওষুধ আছে।`,
    timesOfDay: ["সকাল", "দুপুর", "রাত"],
  },
  "mr-IN": {
    consult: "मी याबद्दल सल्ला देऊ शकत नाही. कृपया तुमच्या फार्मासिस्टचा सल्ला घ्या.",
    noInfo: "या औषधाबद्दल माझ्याकडे खात्रीशीर माहिती नाही. कृपया तुमच्या फार्मासिस्टचा सल्ला घ्या.",
    offTopic: "मी फक्त तुमच्या औषधांबद्दल मदत करू शकतो.",
    askPerson: "हे प्रिस्क्रिप्शन कोणासाठी आहे? कृपया सांगा (जसे आई, बाबा, किंवा माझ्यासाठी) म्हणजे मी जुनी प्रिस्क्रिप्शन्स पाहू शकेन.",
    noOlderPrescription: (person) =>
      person
        ? `तुलना करण्यासाठी माझ्याकडे ${person} चे जुने प्रिस्क्रिप्शन नाही.`
        : "तुलना करण्यासाठी माझ्याकडे जुने प्रिस्क्रिप्शन नाही.",
    compare: {
      same: "यामध्ये जुन्या प्रिस्क्रिप्शनसारखीच औषधे आणि मात्रा आहेत.",
      added: (names) => `नवीन जोडलेली: ${names}.`,
      notOnNewPaper: (names) => `नवीन कागदावर नाही: ${names}.`,
      changed: (details) => `बदल: ${details}.`,
      unclear: (details) => `कागदावर स्पष्ट नाही (तुलना केली नाही): ${details}.`,
      to: "पासून",
      fields: { name: "नाव", strength: "ताकद", dose: "डोस", frequency: "किती वेळा", days: "दिवस" },
    },
    count: (n) => `तुमच्या प्रिस्क्रिप्शनमध्ये ${n} औषधे आहेत.`,
    timesOfDay: ["सकाळी", "दुपारी", "रात्री"],
  },
  "te-IN": {
    consult: "దీని గురించి నేను సలహా ఇవ్వలేను. దయచేసి మీ ఫార్మసిస్ట్‌ను సంప్రదించండి.",
    noInfo: "ఈ మందు గురించి నా దగ్గర నమ్మదగిన సమాచారం లేదు. దయచేసి మీ ఫార్మసిస్ట్‌ను సంప్రదించండి.",
    offTopic: "నేను మీ మందుల గురించి మాత్రమే సహాయం చేయగలను.",
    askPerson: "ఈ ప్రిస్క్రిప్షన్ ఎవరి కోసం? దయచేసి చెప్పండి (ఉదాహరణకు, అమ్మ, నాన్న, లేదా నాకు) అప్పుడు పాత ప్రిస్క్రిప్షన్‌లు చూడగలను.",
    noOlderPrescription: (person) =>
      person
        ? `పోల్చడానికి నా దగ్గర ${person} పాత ప్రిస్క్రిప్షన్ లేదు.`
        : "పోల్చడానికి నా దగ్గర పాత ప్రిస్క్రిప్షన్ లేదు.",
    compare: {
      same: "ఇందులో పాత ప్రిస్క్రిప్షన్‌లో ఉన్న మందులు మరియు మోతాదులే ఉన్నాయి.",
      added: (names) => `కొత్తగా చేర్చబడినవి: ${names}.`,
      notOnNewPaper: (names) => `కొత్త కాగితంపై లేదు: ${names}.`,
      changed: (details) => `మార్పులు: ${details}.`,
      unclear: (details) => `కాగితంపై స్పష్టంగా లేదు (పోల్చలేదు): ${details}.`,
      to: "నుండి",
      fields: { name: "పేరు", strength: "బలం", dose: "మోతాదు", frequency: "ఎన్నిసార్లు", days: "రోజులు" },
    },
    count: (n) => `మీ ప్రిస్క్రిప్షన్‌లో ${n} మందులు ఉన్నాయి.`,
    timesOfDay: ["ఉదయం", "మధ్యాహ్నం", "రాత్రి"],
  },
  "kn-IN": {
    consult: "ಇದರ ಬಗ್ಗೆ ನಾನು ಸಲಹೆ ನೀಡಲಾರೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಔಷಧಿಕಾರರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
    noInfo: "ಈ ಔಷಧದ ಬಗ್ಗೆ ನನ್ನ ಬಳಿ ನಂಬಲರ್ಹ ಮಾಹಿತಿ ಇಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಔಷಧಿಕಾರರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
    offTopic: "ನಿಮ್ಮ ಔಷಧಗಳ ಬಗ್ಗೆ ಮಾತ್ರ ನಾನು ಸಹಾಯ ಮಾಡಬಲ್ಲೆ.",
    askPerson: "ಈ ಔಷಧ ಚೀಟಿ ಯಾರಿಗಾಗಿ? ದಯವಿಟ್ಟು ತಿಳಿಸಿ (ಉದಾಹರಣೆಗೆ, ಅಮ್ಮ, ಅಪ್ಪ, ಅಥವಾ ನನಗೆ) ಆಗ ಹಳೆಯ ಚೀಟಿಗಳನ್ನು ನೋಡಬಹುದು.",
    noOlderPrescription: (person) =>
      person
        ? `ಹೋಲಿಸಲು ನನ್ನ ಬಳಿ ${person} ಅವರ ಹಳೆಯ ಔಷಧ ಚೀಟಿ ಇಲ್ಲ.`
        : "ಹೋಲಿಸಲು ನನ್ನ ಬಳಿ ಹಳೆಯ ಔಷಧ ಚೀಟಿ ಇಲ್ಲ.",
    compare: {
      same: "ಇದರಲ್ಲಿ ಹಳೆಯ ಔಷಧ ಚೀಟಿಯಲ್ಲಿರುವ ಅದೇ ಔಷಧಗಳು ಮತ್ತು ಪ್ರಮಾಣಗಳಿವೆ.",
      added: (names) => `ಹೊಸದಾಗಿ ಸೇರಿಸಲಾಗಿದೆ: ${names}.`,
      notOnNewPaper: (names) => `ಹೊಸ ಚೀಟಿಯಲ್ಲಿ ಇಲ್ಲ: ${names}.`,
      changed: (details) => `ಬದಲಾವಣೆಗಳು: ${details}.`,
      unclear: (details) => `ಚೀಟಿಯಲ್ಲಿ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ (ಹೋಲಿಸಲಾಗಿಲ್ಲ): ${details}.`,
      to: "ನಿಂದ",
      fields: { name: "ಹೆಸರು", strength: "ಶಕ್ತಿ", dose: "ಪ್ರಮಾಣ", frequency: "ಎಷ್ಟು ಬಾರಿ", days: "ದಿನಗಳು" },
    },
    count: (n) => `ನಿಮ್ಮ ಔಷಧ ಚೀಟಿಯಲ್ಲಿ ${n} ಔಷಧಗಳಿವೆ.`,
    timesOfDay: ["ಬೆಳಿಗ್ಗೆ", "ಮಧ್ಯಾಹ್ನ", "ರಾತ್ರಿ"],
  },
  "gu-IN": {
    consult: "હું આ વિશે સલાહ આપી શકતો નથી. કૃપા કરીને તમારા ફાર્માસિસ્ટની સલાહ લો.",
    noInfo: "આ દવા વિશે મારી પાસે ભરોસાપાત્ર માહિતી નથી. કૃપા કરીને તમારા ફાર્માસિસ્ટની સલાહ લો.",
    offTopic: "હું ફક્ત તમારી દવાઓ વિશે મદદ કરી શકું છું.",
    askPerson: "આ પ્રિસ્ક્રિપ્શન કોના માટે છે? કૃપા કરીને જણાવો (જેમ કે મમ્મી, પપ્પા, અથવા મારા માટે) જેથી હું જૂના પ્રિસ્ક્રિપ્શન જોઈ શકું.",
    noOlderPrescription: (person) =>
      person
        ? `સરખાવવા માટે મારી પાસે ${person} નું કોઈ જૂનું પ્રિસ્ક્રિપ્શન નથી.`
        : "સરખાવવા માટે મારી પાસે કોઈ જૂનું પ્રિસ્ક્રિપ્શન નથી.",
    compare: {
      same: "આમાં જૂના પ્રિસ્ક્રિપ્શન જેવી જ દવાઓ અને માત્રા છે.",
      added: (names) => `નવું ઉમેરાયેલ: ${names}.`,
      notOnNewPaper: (names) => `નવા કાગળ પર નથી: ${names}.`,
      changed: (details) => `ફેરફાર: ${details}.`,
      unclear: (details) => `કાગળ પર સ્પષ્ટ નથી (સરખાવ્યું નથી): ${details}.`,
      to: "થી",
      fields: { name: "નામ", strength: "શક્તિ", dose: "ડોઝ", frequency: "કેટલી વાર", days: "દિવસ" },
    },
    count: (n) => `તમારી પ્રિસ્ક્રિપ્શનમાં ${n} દવાઓ છે.`,
    timesOfDay: ["સવારે", "બપોરે", "રાત્રે"],
  },
  "pa-IN": {
    consult: "ਮੈਂ ਇਸ ਬਾਰੇ ਸਲਾਹ ਨਹੀਂ ਦੇ ਸਕਦਾ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੇ ਫਾਰਮਾसिस्ट ਦੀ ਸਲਾਹ ਲਓ।",
    noInfo: "ਮੇਰੇ ਕੋਲ ਇਸ ਦਵਾਈ ਬਾਰੇ ਭਰੋਸੇਯੋਗ ਜਾਣਕਾਰੀ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੇ ਫਾਰਮਾਸਿਸਟ ਦੀ ਸਲਾਹ ਲਓ।",
    offTopic: "ਮੈਂ ਸਿਰਫ਼ ਤੁਹਾਡੀਆਂ ਦਵਾਈਆਂ ਬਾਰੇ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ।",
    askPerson: "ਇਹ ਪਰਚੀ ਕਿਸ ਲਈ ਹੈ? ਕਿਰਪਾ ਕਰਕੇ ਦੱਸੋ (ਜਿਵੇਂ ਮੰਮੀ, ਪਾਪਾ, ਜਾਂ ਮੇਰੇ ਲਈ) ਤਾਂ ਜੋ ਮੈਂ ਪੁਰਾਣੀ ਪਰਚੀ ਦੇਖ ਸਕਾਂ।",
    noOlderPrescription: (person) =>
      person
        ? `ਤੁਲਨਾ ਕਰਨ ਲਈ ਮੇਰੇ ਕੋਲ ${person} ਦੀ ਕੋਈ ਪੁਰਾਣੀ ਪਰਚੀ ਨਹੀਂ ਹੈ।`
        : "ਤੁਲਨਾ ਕਰਨ ਲਈ ਮੇਰੇ ਕੋਲ ਕੋਈ ਪੁਰਾਣੀ ਪਰਚੀ ਨਹੀਂ ਹੈ।",
    compare: {
      same: "ਇਸ ਵਿੱਚ ਪੁਰਾਣੀ ਪਰਚੀ ਵਰਗੀਆਂ ਹੀ ਦਵਾਈਆਂ ਅਤੇ ਖੁਰਾਕਾਂ ਹਨ।",
      added: (names) => `ਨਵੀਂ ਸ਼ਾਮਲ: ${names}।`,
      notOnNewPaper: (names) => `ਨਵੇਂ ਕਾਗਜ਼ ਉੱਤੇ ਨਹੀਂ ਹੈ: ${names}।`,
      changed: (details) => `ਬਦਲਾਅ: ${details}।`,
      unclear: (details) => `ਕਾਗਜ਼ ਉੱਤੇ ਸਪੱਸ਼ਟ ਨਹੀਂ ਹੈ (ਤੁਲਨਾ ਨਹੀਂ ਕੀਤੀ): ${details}।`,
      to: "ਤੋਂ",
      fields: { name: "ਨਾਮ", strength: "ਤਾਕਤ", dose: "ਖੁਰਾਕ", frequency: "ਕਿੰਨੀ ਵਾਰ", days: "ਦਿਨ" },
    },
    count: (n) => `ਤੁਹਾਡੀ ਪਰਚੀ ਉੱਤੇ ${n} ਦਵਾਈਆਂ ਹਨ।`,
    timesOfDay: ["ਸਵੇਰੇ", "ਦੁਪਹਿਰ", "ਰਾਤ"],
  },
  "ml-IN": {
    consult: "ഇതിനെക്കുറിച്ച് എനിക്ക് ഉപദേശം നൽകാൻ കഴിയില്ല. ദയവായി നിങ്ങളുടെ ഫാർമസിസ്റ്റിനെ സമീപിക്കുക.",
    noInfo: "ഈ മരുന്നിനെക്കുറിച്ച് എന്റെ പക്കൽ വിശ്വസനീയമായ വിവരങ്ങളില്ല. ദയവായി നിങ്ങളുടെ ഫാർമസിസ്റ്റിനെ സമീപിക്കുക.",
    offTopic: "നിങ്ങളുടെ മരുന്നുകളെക്കുറിച്ച് മാത്രമേ എനിക്ക് സഹായിക്കാൻ കഴിയൂ.",
    askPerson: "ഈ കുറിപ്പടി ആർക്കുള്ളതാണ്? പഴയ കുറിപ്പടികൾ പരിശോധിക്കാൻ ദയവായി പറയുക (ഉദാഹരണത്തിന്, അമ്മ, അച്ഛൻ, അല്ലെങ്കിൽ എനിക്ക്).",
    noOlderPrescription: (person) =>
      person
        ? `താരതമ്യം ചെയ്യാൻ എന്റെ പക്കൽ ${person}-ന്റെ പഴയ കുറിപ്പടി ഇല്ല.`
        : "താരതമ്യം ചെയ്യാൻ എന്റെ പക്കൽ പഴയ കുറിപ്പടി ഇല്ല.",
    compare: {
      same: "ഇതിൽ പഴയ കുറിപ്പടിയിലെ അതേ മരുന്നുകളും അളവുകളുമാണ് ഉള്ളത്.",
      added: (names) => `പുതുതായി ചേർത്തവ: ${names}.`,
      notOnNewPaper: (names) => `പുതിയ പേപ്പറിൽ ഇല്ല: ${names}.`,
      changed: (details) => `മാറ്റങ്ങൾ: ${details}.`,
      unclear: (details) => `പേപ്പറിൽ വ്യക്തമല്ല (താരതമ്യം ചെയ്തില്ല): ${details}.`,
      to: "മുതൽ",
      fields: { name: "പേര്", strength: "ശക്തി", dose: "അളവ്", frequency: "എത്ര തവണ", days: "ദിവസം" },
    },
    count: (n) => `നിങ്ങളുടെ കുറിപ്പടിയിൽ ${n} മരുന്നുകളുണ്ട്.`,
    timesOfDay: ["രാവിലെ", "ഉച്ചയ്ക്ക്", "രാത്രി"],
  },
  "od-IN": {
    consult: "ମୁଁ ଏ ବିଷୟରେ ପରାମର୍ଶ ଦେଇପାରିବି ନାହିଁ। ଦୟାକରି ଆପଣଙ୍କ ଫାର୍ମାସିଷ୍ଟଙ୍କ ପରାମର୍ଶ ନିଅନ୍ତୁ।",
    noInfo: "ଏହି ଔଷଧ ବିଷୟରେ ମୋ ପାଖରେ ନିର୍ଭରଯୋଗ୍ୟ ସୂଚନା ନାହିଁ। ଦୟାକରି ଆପଣଙ୍କ ଫାର୍ମାସିଷ୍ଟଙ୍କ ପରାମର୍ଶ ନିଅନ୍ତୁ।",
    offTopic: "ମୁଁ କେବଳ ଆପଣଙ୍କ ଔଷଧ ବିଷୟରେ ସାହାଯ୍ୟ କରିପାରିବି।",
    askPerson: "ଏହି ପ୍ରେସକ୍ରିପ୍ସନ୍ କାହା ପାଇଁ? ଦୟାକରି କୁହନ୍ତୁ (ଯେପରିକି ମାଆ, ବାପା, କିମ୍ବା ମୋ ପାଇଁ) ଯେପରି ମୁଁ ପୁରୁଣା ପ୍ରେସକ୍ରିପ୍ସନ୍ ଦେଖିପାରିବି।",
    noOlderPrescription: (person) =>
      person
        ? `ତୁଳନା କରିବା ପାଇଁ ମୋ ପାଖରେ ${person}ଙ୍କର କୌଣସି ପୁରୁଣା ପ୍ରେସକ୍ରିପ୍ସନ୍ ନାହିଁ।`
        : "ତୁଳନା କରିବା ପାଇଁ ମୋ ପାଖରେ କୌଣସି ପୁରୁଣା ପ୍ରେସକ୍ରିପ୍ସନ୍ ନାହିଁ।",
    compare: {
      same: "ଏଥିରେ ପୁରୁଣା ପ୍ରେସକ୍ରିପ୍ସନ୍ ପରି ସମାନ ଔଷଧ ଏବଂ ମାତ୍ରା ଅଛି।",
      added: (names) => `ନୂଆ ଯୋଡ଼ାଯାଇଛି: ${names}।`,
      notOnNewPaper: (names) => `ନୂଆ କାଗଜରେ ନାହିଁ: ${names}।`,
      changed: (details) => `ପରିବର୍ତ୍ତନ: ${details}।`,
      unclear: (details) => `କାଗଜରେ ସ୍ପଷ୍ଟ ନୁହେँ (ତୁଳନା କରାଯାଇନାହିଁ): ${details}।`,
      to: "ରୁ",
      fields: { name: "ନାମ", strength: "ଶକ୍ତି", dose: "ମାତ୍ରା", frequency: "କେତେଥର", days: "ଦିନ" },
    },
    count: (n) => `ଆପଣଙ୍କ ପ୍ରେସକ୍ରିପ୍ସନରେ ${n}ଟି ଔଷଧ ଅଛି।`,
    timesOfDay: ["ସକାଳ", "ମଧ୍ୟାହ୍ନ", "ରାତି"],
  },
};

export const isAskPersonPrompt = (text: string): boolean =>
  Object.values(AGENT_COPY).some((entry) => entry.askPerson === text);

export function askCopy(language: Language): AskCopy & AgentCopy {
  return { ...COPY[language], ...AGENT_COPY[language] };
}
