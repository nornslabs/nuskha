import type { Language } from "@/lib/records";

export const SAFETY_LINE_BY_LANGUAGE: Record<Language, string> = {
  "en-IN": "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
  "hi-IN": "यह आपकी पर्ची में लिखी बातों का विवरण है। यह चिकित्सकीय सलाह नहीं है। खुराक की पुष्टि अपने डॉक्टर या फार्मासिस्ट से करें।",
  "bn-IN": "এটি আপনার প্রেসক্রিপশনে লেখা বিষয়গুলো ব্যাখ্যা করে। এটি চিকিৎসা পরামর্শ নয়। ওষুধের মাত্রা আপনার ডাক্তার বা ফার্মাসিস্টের সঙ্গে নিশ্চিত করুন।",
  "mr-IN": "हे तुमच्या प्रिस्क्रिप्शनमध्ये लिहिलेल्या गोष्टी समजावते. हा वैद्यकीय सल्ला नाही. औषधाची मात्रा तुमच्या डॉक्टर किंवा फार्मासिस्टकडून निश्चित करा.",
  "ta-IN": "இது உங்கள் மருந்துச் சீட்டில் எழுதப்பட்டதை விளக்குகிறது. இது மருத்துவ ஆலோசனை அல்ல. மருந்தின் அளவை உங்கள் மருத்துவர் அல்லது மருந்தாளரிடம் உறுதிப்படுத்துங்கள்.",
  "te-IN": "ఇది మీ ప్రిస్క్రిప్షన్‌లో రాసిన విషయాలను వివరిస్తుంది. ఇది వైద్య సలహా కాదు. మందు మోతాదును మీ డాక్టర్ లేదా ఫార్మసిస్ట్‌తో నిర్ధారించుకోండి.",
  "kn-IN": "ಇದು ನಿಮ್ಮ ಔಷಧ ಚೀಟಿಯಲ್ಲಿ ಬರೆದಿರುವುದನ್ನು ವಿವರಿಸುತ್ತದೆ. ಇದು ವೈದ್ಯಕೀಯ ಸಲಹೆಯಲ್ಲ. ಔಷಧದ ಪ್ರಮಾಣವನ್ನು ನಿಮ್ಮ ವೈದ್ಯರು ಅಥವಾ ಔಷಧಿಕಾರರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
  "gu-IN": "આ તમારી પ્રિસ્ક્રિપ્શનમાં લખેલી વાત સમજાવે છે. આ તબીબી સલાહ નથી. દવાની માત્રાની ખાતરી તમારા ડૉક્ટર અથવા ફાર્માસિસ્ટ સાથે કરો.",
  "pa-IN": "ਇਹ ਤੁਹਾਡੀ ਪਰਚੀ ਉੱਤੇ ਲਿਖੀ ਗੱਲ ਸਮਝਾਉਂਦਾ ਹੈ। ਇਹ ਡਾਕਟਰੀ ਸਲਾਹ ਨਹੀਂ ਹੈ। ਦਵਾਈ ਦੀ ਮਾਤਰਾ ਆਪਣੇ ਡਾਕਟਰ ਜਾਂ ਫਾਰਮਾਸਿਸਟ ਨਾਲ ਪੱਕੀ ਕਰੋ।",
  "ml-IN": "ഇത് നിങ്ങളുടെ കുറിപ്പടിയിൽ എഴുതിയിരിക്കുന്നത് വിശദീകരിക്കുന്നു. ഇത് വൈദ്യോപദേശം അല്ല. മരുന്നിന്റെ അളവ് ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ഉറപ്പാക്കുക.",
  "od-IN": "ଏହା ଆପଣଙ୍କ ପ୍ରେସକ୍ରିପ୍ସନରେ ଲେଖାଥିବା କଥା ବୁଝାଏ। ଏହା ଡାକ୍ତରୀ ପରାମର୍ଶ ନୁହେଁ। ଔଷଧର ମାତ୍ରା ଡାକ୍ତର କିମ୍ବା ଫାର୍ମାସିଷ୍ଟଙ୍କ ସହ ନିଶ୍ଚିତ କରନ୍ତୁ।",
};

// The warning sentences outside English, Hindi and Tamil have not been checked by a native speaker.
export const EXPLANATION_COPY: Record<Language, {
  summary: string;
  noMedicines: string;
  fields: Record<"name" | "strength" | "form" | "dose" | "frequency" | "foodTiming" | "otherInstructions" | "days", string>;
  notClear: (fields: string) => string;
  notWritten: (fields: string) => string;
  seemsToSay: (words: string) => string;
  paperSays: (words: string) => string;
  confirm: string;
  take: string;
  timesPerDay: (count: number) => string;
  whenNeeded: string;
  beforeFood: string;
  afterFood: string;
  days: (count: number) => string;
}> = {
  "en-IN": {
    summary: "Here is what your prescription says.", noMedicines: "No medicines were found on this prescription.",
    fields: { name: "name", strength: "strength", form: "form", dose: "dose", frequency: "how often", foodTiming: "food timing", otherInstructions: "other instructions", days: "number of days" },
    notClear: (fields) => `Not clear: ${fields}.`, notWritten: (fields) => `Not written: ${fields}.`,
    seemsToSay: (words) => `It looks like your paper says: ${words}, but I am not certain.`,
    paperSays: (words) => `Your paper says: ${words}.`, confirm: "Please confirm with your pharmacist.",
    take: "Take", timesPerDay: (n) => `${n} times a day`,
    whenNeeded: "only when needed", beforeFood: "before food", afterFood: "after food", days: (n) => `${n} days`,
  },
  "hi-IN": {
    summary: "आपकी पर्ची में लिखी जानकारी यह है।", noMedicines: "इस पर्ची में कोई दवा नहीं मिली।",
    fields: { name: "नाम", strength: "ताकत", form: "प्रकार", dose: "खुराक", frequency: "कितनी बार", foodTiming: "खाने का समय", otherInstructions: "अन्य निर्देश", days: "दिनों की संख्या" },
    notClear: (fields) => `साफ़ नहीं: ${fields}.`, notWritten: (fields) => `लिखा नहीं है: ${fields}.`,
    seemsToSay: (words) => `आपकी पर्ची में शायद लिखा है: ${words}, पर यह पक्का नहीं है।`,
    paperSays: (words) => `आपकी पर्ची में लिखा है: ${words}.`, confirm: "कृपया फार्मासिस्ट से पुष्टि करें।",
    take: "लें", timesPerDay: (n) => `दिन में ${n} बार`,
    whenNeeded: "ज़रूरत पड़ने पर ही", beforeFood: "खाने से पहले", afterFood: "खाने के बाद", days: (n) => `${n} दिन`,
  },
  "bn-IN": {
    summary: "আপনার প্রেসক্রিপশনে যা লেখা আছে তা এখানে দেওয়া হলো।", noMedicines: "এই প্রেসক্রিপশনে কোনো ওষুধ পাওয়া যায়নি।",
    fields: { name: "নাম", strength: "শক্তি", form: "ধরন", dose: "মাত্রা", frequency: "কতবার", foodTiming: "খাওয়ার সময়", otherInstructions: "অন্য নির্দেশ", days: "দিনের সংখ্যা" },
    notClear: (fields) => `স্পষ্ট নয়: ${fields}.`, notWritten: (fields) => `লেখা নেই: ${fields}.`,
    seemsToSay: (words) => `আপনার প্রেসক্রিপশনে সম্ভবত লেখা আছে: ${words}, তবে এটি নিশ্চিত নয়।`,
    paperSays: (words) => `আপনার প্রেসক্রিপশনে লেখা আছে: ${words}.`, confirm: "ফার্মাসিস্টের সঙ্গে নিশ্চিত করুন।",
    take: "নিন", timesPerDay: (n) => `দিনে ${n} বার`,
    whenNeeded: "শুধু প্রয়োজন হলে", beforeFood: "খাওয়ার আগে", afterFood: "খাওয়ার পরে", days: (n) => `${n} দিন`,
  },
  "mr-IN": {
    summary: "तुमच्या प्रिस्क्रिप्शनमध्ये लिहिलेली माहिती येथे आहे.", noMedicines: "या प्रिस्क्रिप्शनमध्ये औषधे आढळली नाहीत.",
    fields: { name: "नाव", strength: "ताकद", form: "प्रकार", dose: "मात्रा", frequency: "किती वेळा", foodTiming: "जेवणाची वेळ", otherInstructions: "इतर सूचना", days: "दिवसांची संख्या" },
    notClear: (fields) => `स्पष्ट नाही: ${fields}.`, notWritten: (fields) => `लिहिलेले नाही: ${fields}.`,
    seemsToSay: (words) => `तुमच्या प्रिस्क्रिप्शनमध्ये बहुधा लिहिले आहे: ${words}, पण हे नक्की नाही.`,
    paperSays: (words) => `तुमच्या प्रिस्क्रिप्शनमध्ये लिहिले आहे: ${words}.`, confirm: "फार्मासिस्टकडून खात्री करा.",
    take: "घ्या", timesPerDay: (n) => `दिवसातून ${n} वेळा`,
    whenNeeded: "फक्त गरज असल्यास", beforeFood: "जेवणापूर्वी", afterFood: "जेवणानंतर", days: (n) => `${n} दिवस`,
  },
  "ta-IN": {
    summary: "உங்கள் மருந்துச் சீட்டில் எழுதப்பட்ட தகவல் இதோ.", noMedicines: "இந்த மருந்துச் சீட்டில் மருந்துகள் எதுவும் கிடைக்கவில்லை.",
    fields: { name: "பெயர்", strength: "வலிமை", form: "வகை", dose: "அளவு", frequency: "எத்தனை முறை", foodTiming: "உணவு நேரம்", otherInstructions: "பிற குறிப்புகள்", days: "நாட்களின் எண்ணிக்கை" },
    notClear: (fields) => `தெளிவாக இல்லை: ${fields}.`, notWritten: (fields) => `எழுதப்படவில்லை: ${fields}.`,
    seemsToSay: (words) => `உங்கள் சீட்டில் ${words} என்று எழுதியிருப்பது போலத் தெரிகிறது, ஆனால் உறுதியாகத் தெரியவில்லை.`,
    paperSays: (words) => `உங்கள் சீட்டில் எழுதியிருப்பது: ${words}.`, confirm: "மருந்தாளரிடம் உறுதிப்படுத்துங்கள்.",
    take: "எடுத்துக்கொள்ளுங்கள்", timesPerDay: (n) => `ஒரு நாளில் ${n} முறை`,
    whenNeeded: "தேவைப்பட்டால் மட்டும்", beforeFood: "உணவுக்கு முன்", afterFood: "உணவுக்குப் பின்", days: (n) => `${n} நாட்கள்`,
  },
  "te-IN": {
    summary: "మీ ప్రిస్క్రిప్షన్‌లో రాసిన సమాచారం ఇది.", noMedicines: "ఈ ప్రిస్క్రిప్షన్‌లో మందులు కనిపించలేదు.",
    fields: { name: "పేరు", strength: "శక్తి", form: "రకం", dose: "మోతాదు", frequency: "ఎన్నిసార్లు", foodTiming: "భోజన సమయం", otherInstructions: "ఇతర సూచనలు", days: "రోజుల సంఖ్య" },
    notClear: (fields) => `స్పష్టంగా లేదు: ${fields}.`, notWritten: (fields) => `రాయలేదు: ${fields}.`,
    seemsToSay: (words) => `మీ చీటీలో ${words} అని రాసినట్టు ఉంది, కానీ కచ్చితంగా తెలియదు.`,
    paperSays: (words) => `మీ చీటీలో రాసింది: ${words}.`, confirm: "ఫార్మసిస్ట్‌తో నిర్ధారించుకోండి.",
    take: "తీసుకోండి", timesPerDay: (n) => `రోజుకు ${n} సార్లు`,
    whenNeeded: "అవసరమైనప్పుడు మాత్రమే", beforeFood: "భోజనానికి ముందు", afterFood: "భోజనం తర్వాత", days: (n) => `${n} రోజులు`,
  },
  "kn-IN": {
    summary: "ನಿಮ್ಮ ಔಷಧ ಚೀಟಿಯಲ್ಲಿ ಬರೆದಿರುವ ಮಾಹಿತಿ ಇಲ್ಲಿದೆ.", noMedicines: "ಈ ಔಷಧ ಚೀಟಿಯಲ್ಲಿ ಔಷಧಗಳು ಕಂಡುಬಂದಿಲ್ಲ.",
    fields: { name: "ಹೆಸರು", strength: "ಶಕ್ತಿ", form: "ರೂಪ", dose: "ಪ್ರಮಾಣ", frequency: "ಎಷ್ಟು ಬಾರಿ", foodTiming: "ಊಟದ ಸಮಯ", otherInstructions: "ಇತರ ಸೂಚನೆಗಳು", days: "ದಿನಗಳ ಸಂಖ್ಯೆ" },
    notClear: (fields) => `ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ: ${fields}.`, notWritten: (fields) => `ಬರೆಯಲಾಗಿಲ್ಲ: ${fields}.`,
    seemsToSay: (words) => `ನಿಮ್ಮ ಚೀಟಿಯಲ್ಲಿ ${words} ಎಂದು ಬರೆದಂತೆ ಕಾಣುತ್ತದೆ, ಆದರೆ ಖಚಿತವಿಲ್ಲ.`,
    paperSays: (words) => `ನಿಮ್ಮ ಚೀಟಿಯಲ್ಲಿ ಬರೆದಿರುವುದು: ${words}.`, confirm: "ಔಷಧಿಕಾರರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
    take: "ತೆಗೆದುಕೊಳ್ಳಿ", timesPerDay: (n) => `ದಿನಕ್ಕೆ ${n} ಬಾರಿ`,
    whenNeeded: "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ", beforeFood: "ಊಟಕ್ಕೆ ಮೊದಲು", afterFood: "ಊಟದ ನಂತರ", days: (n) => `${n} ದಿನಗಳು`,
  },
  "gu-IN": {
    summary: "તમારા પ્રિસ્ક્રિપ્શનમાં લખેલી માહિતી અહીં છે.", noMedicines: "આ પ્રિસ્ક્રિપ્શનમાં કોઈ દવા મળી નથી.",
    fields: { name: "નામ", strength: "શક્તિ", form: "પ્રકાર", dose: "માત્રા", frequency: "કેટલી વાર", foodTiming: "જમવાનો સમય", otherInstructions: "અન્ય સૂચના", days: "દિવસોની સંખ્યા" },
    notClear: (fields) => `સ્પષ્ટ નથી: ${fields}.`, notWritten: (fields) => `લખેલું નથી: ${fields}.`,
    seemsToSay: (words) => `તમારી પ્રિસ્ક્રિપ્શનમાં કદાચ લખ્યું છે: ${words}, પણ આ પાકું નથી.`,
    paperSays: (words) => `તમારી પ્રિસ્ક્રિપ્શનમાં લખ્યું છે: ${words}.`, confirm: "ફાર્માસિસ્ટ સાથે ખાતરી કરો.",
    take: "લો", timesPerDay: (n) => `દિવસમાં ${n} વાર`,
    whenNeeded: "માત્ર જરૂર પડે ત્યારે", beforeFood: "જમ્યા પહેલાં", afterFood: "જમ્યા પછી", days: (n) => `${n} દિવસ`,
  },
  "pa-IN": {
    summary: "ਤੁਹਾਡੀ ਪਰਚੀ ਉੱਤੇ ਲਿਖੀ ਜਾਣਕਾਰੀ ਇਹ ਹੈ।", noMedicines: "ਇਸ ਪਰਚੀ ਉੱਤੇ ਕੋਈ ਦਵਾਈ ਨਹੀਂ ਮਿਲੀ।",
    fields: { name: "ਨਾਮ", strength: "ਤਾਕਤ", form: "ਕਿਸਮ", dose: "ਮਾਤਰਾ", frequency: "ਕਿੰਨੀ ਵਾਰ", foodTiming: "ਖਾਣੇ ਦਾ ਸਮਾਂ", otherInstructions: "ਹੋਰ ਹਦਾਇਤਾਂ", days: "ਦਿਨਾਂ ਦੀ ਗਿਣਤੀ" },
    notClear: (fields) => `ਸਾਫ਼ ਨਹੀਂ: ${fields}.`, notWritten: (fields) => `ਲਿਖਿਆ ਨਹੀਂ: ${fields}.`,
    seemsToSay: (words) => `ਤੁਹਾਡੀ ਪਰਚੀ ਉੱਤੇ ਸ਼ਾਇਦ ਲਿਖਿਆ ਹੈ: ${words}, ਪਰ ਇਹ ਪੱਕਾ ਨਹੀਂ।`,
    paperSays: (words) => `ਤੁਹਾਡੀ ਪਰਚੀ ਉੱਤੇ ਲਿਖਿਆ ਹੈ: ${words}.`, confirm: "ਫਾਰਮਾਸਿਸਟ ਨਾਲ ਪੱਕੀ ਕਰੋ।",
    take: "ਲਵੋ", timesPerDay: (n) => `ਦਿਨ ਵਿੱਚ ${n} ਵਾਰ`,
    whenNeeded: "ਸਿਰਫ਼ ਲੋੜ ਪੈਣ ਤੇ", beforeFood: "ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ", afterFood: "ਖਾਣੇ ਤੋਂ ਬਾਅਦ", days: (n) => `${n} ਦਿਨ`,
  },
  "ml-IN": {
    summary: "നിങ്ങളുടെ കുറിപ്പടിയിൽ എഴുതിയ വിവരങ്ങൾ ഇതാ.", noMedicines: "ഈ കുറിപ്പടിയിൽ മരുന്നുകളൊന്നും കണ്ടെത്തിയില്ല.",
    fields: { name: "പേര്", strength: "ശക്തി", form: "രൂപം", dose: "അളവ്", frequency: "എത്ര തവണ", foodTiming: "ഭക്ഷണ സമയം", otherInstructions: "മറ്റ് നിർദ്ദേശങ്ങൾ", days: "ദിവസങ്ങളുടെ എണ്ണം" },
    notClear: (fields) => `വ്യക്തമല്ല: ${fields}.`, notWritten: (fields) => `എഴുതിയിട്ടില്ല: ${fields}.`,
    seemsToSay: (words) => `നിങ്ങളുടെ കുറിപ്പടിയിൽ ${words} എന്ന് എഴുതിയതായി തോന്നുന്നു, പക്ഷേ ഉറപ്പില്ല.`,
    paperSays: (words) => `നിങ്ങളുടെ കുറിപ്പടിയിൽ എഴുതിയത്: ${words}.`, confirm: "ഫാർമസിസ്റ്റിനോട് ഉറപ്പാക്കുക.",
    take: "കഴിക്കുക", timesPerDay: (n) => `ദിവസത്തിൽ ${n} തവണ`,
    whenNeeded: "ആവശ്യമുള്ളപ്പോൾ മാത്രം", beforeFood: "ഭക്ഷണത്തിന് മുമ്പ്", afterFood: "ഭക്ഷണത്തിന് ശേഷം", days: (n) => `${n} ദിവസം`,
  },
  "od-IN": {
    summary: "ଆପଣଙ୍କ ପ୍ରେସକ୍ରିପ୍ସନରେ ଲେଖାଥିବା ସୂଚନା ଏଠାରେ ଅଛି।", noMedicines: "ଏହି ପ୍ରେସକ୍ରିପ୍ସନରେ କୌଣସି ଔଷଧ ମିଳିଲା ନାହିଁ।",
    fields: { name: "ନାମ", strength: "ଶକ୍ତି", form: "ପ୍ରକାର", dose: "ମାତ୍ରା", frequency: "କେତେ ଥର", foodTiming: "ଖାଇବା ସମୟ", otherInstructions: "ଅନ୍ୟ ନିର୍ଦ୍ଦେଶ", days: "ଦିନ ସଂଖ୍ୟା" },
    notClear: (fields) => `ସ୍ପଷ୍ଟ ନୁହେଁ: ${fields}.`, notWritten: (fields) => `ଲେଖା ନାହିଁ: ${fields}.`,
    seemsToSay: (words) => `ଆପଣଙ୍କ ପ୍ରେସକ୍ରିପ୍ସନରେ ବୋଧହୁଏ ଲେଖା ଅଛି: ${words}, କିନ୍ତୁ ଏହା ନିଶ୍ଚିତ ନୁହେଁ।`,
    paperSays: (words) => `ଆପଣଙ୍କ ପ୍ରେସକ୍ରିପ୍ସନରେ ଲେଖା ଅଛି: ${words}.`, confirm: "ଫାର୍ମାସିଷ୍ଟଙ୍କ ସହ ନିଶ୍ଚିତ କରନ୍ତୁ।",
    take: "ନିଅନ୍ତୁ", timesPerDay: (n) => `ଦିନକୁ ${n} ଥର`,
    whenNeeded: "କେବଳ ଆବଶ୍ୟକ ହେଲେ", beforeFood: "ଖାଇବା ପୂର୍ବରୁ", afterFood: "ଖାଇବା ପରେ", days: (n) => `${n} ଦିନ`,
  },
};
