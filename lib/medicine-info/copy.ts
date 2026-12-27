import type { Language } from "@/lib/records";

type LookupCopy = {
  /** "Commonly", never why this doctor chose it (R12.22). */
  uses: (medicine: string, list: string) => string;
  sideEffects: (medicine: string, list: string) => string;
  /** Said after all general information. */
  disclaimer: string;
  /** The same, when any of it was written by hand and so is not from a label. */
  disclaimerByHand: string;
  /** For one of several medicines, when the others were found. */
  noInfoAbout: (medicine: string) => string;
  /** The source could not be reached. Not the same as having no information. */
  unavailable: string;
};

// NOT CHECKED by a native speaker in any language but English.
const COPY: Record<Language, LookupCopy> = {
  "en-IN": {
    uses: (medicine, list) => `${medicine} is commonly used for ${list}.`,
    sideEffects: (medicine, list) => `Possible side effects of ${medicine} include ${list}.`,
    disclaimer: "General information from US medicine labels. It may differ from your medicine. Ask your doctor or pharmacist before making any change.",
    disclaimerByHand: "This is general information. It may differ from your medicine. Ask your doctor or pharmacist before making any change.",
    noInfoAbout: (medicine) => `I don't have reliable information about ${medicine}. Please consult your pharmacist.`,
    unavailable: "I can't look up medicine information right now. Please try again later, or ask your pharmacist.",
  },
  "hi-IN": {
    uses: (medicine, list) => `${medicine} का इस्तेमाल आम तौर पर इनके लिए होता है: ${list}।`,
    sideEffects: (medicine, list) => `${medicine} के संभावित दुष्प्रभाव: ${list}।`,
    disclaimer: "यह अमेरिकी दवा लेबल से ली गई सामान्य जानकारी है। यह आपकी दवा से अलग हो सकती है। कोई भी बदलाव करने से पहले अपने डॉक्टर या फार्मासिस्ट से पूछें।",
    disclaimerByHand: "यह सामान्य जानकारी है। यह आपकी दवा से अलग हो सकती है। कोई भी बदलाव करने से पहले अपने डॉक्टर या फार्मासिस्ट से पूछें।",
    noInfoAbout: (medicine) => `मेरे पास ${medicine} के बारे में भरोसेमंद जानकारी नहीं है। कृपया अपने फार्मासिस्ट से सलाह लें।`,
    unavailable: "मैं अभी दवा की जानकारी नहीं देख पा रहा हूँ। कृपया थोड़ी देर बाद कोशिश करें, या अपने फार्मासिस्ट से पूछें।",
  },
  "ta-IN": {
    uses: (medicine, list) => `${medicine} பொதுவாக இவற்றுக்குப் பயன்படுத்தப்படுகிறது: ${list}.`,
    sideEffects: (medicine, list) => `${medicine} மருந்தின் சாத்தியமான பக்கவிளைவுகள்: ${list}.`,
    disclaimer: "இது அமெரிக்க மருந்து லேபிள்களிலிருந்து எடுக்கப்பட்ட பொதுவான தகவல். உங்கள் மருந்திலிருந்து இது வேறுபடலாம். எந்த மாற்றமும் செய்வதற்கு முன் உங்கள் மருத்துவரிடம் அல்லது மருந்தாளரிடம் கேளுங்கள்.",
    disclaimerByHand: "இது பொதுவான தகவல். உங்கள் மருந்திலிருந்து இது வேறுபடலாம். எந்த மாற்றமும் செய்வதற்கு முன் உங்கள் மருத்துவரிடம் அல்லது மருந்தாளரிடம் கேளுங்கள்.",
    noInfoAbout: (medicine) => `${medicine} பற்றி என்னிடம் நம்பகமான தகவல் இல்லை. தயவுசெய்து உங்கள் மருந்தாளரை அணுகவும்.`,
    unavailable: "இப்போது மருந்துத் தகவலைப் பார்க்க முடியவில்லை. சிறிது நேரம் கழித்து முயற்சிக்கவும், அல்லது உங்கள் மருந்தாளரிடம் கேளுங்கள்.",
  },
  "bn-IN": {
    uses: (medicine, list) => `${medicine} সাধারণত এগুলোর জন্য ব্যবহার করা হয়: ${list}।`,
    sideEffects: (medicine, list) => `${medicine}-এর সম্ভাব্য পার্শ্বপ্রতিক্রিয়া: ${list}।`,
    disclaimer: "এটি মার্কিন ওষুধের লেবেল থেকে নেওয়া সাধারণ তথ্য। আপনার ওষুধের ক্ষেত্রে এটি আলাদা হতে পারে। কোনো পরিবর্তন করার আগে আপনার ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন।",
    disclaimerByHand: "এটি সাধারণ তথ্য। আপনার ওষুধের ক্ষেত্রে এটি আলাদা হতে পারে। কোনো পরিবর্তন করার আগে আপনার ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞাসা করুন।",
    noInfoAbout: (medicine) => `${medicine} সম্পর্কে আমার কাছে নির্ভরযোগ্য তথ্য নেই। অনুগ্রহ করে আপনার ফার্মাসিস্টের পরামর্শ নিন।`,
    unavailable: "আমি এখন ওষুধের তথ্য দেখতে পারছি না। একটু পরে আবার চেষ্টা করুন, অথবা আপনার ফার্মাসিস্টকে জিজ্ঞাসা করুন।",
  },
  "mr-IN": {
    uses: (medicine, list) => `${medicine} सामान्यतः यासाठी वापरले जाते: ${list}.`,
    sideEffects: (medicine, list) => `${medicine} चे संभाव्य दुष्परिणाम: ${list}.`,
    disclaimer: "ही अमेरिकन औषधांच्या लेबलवरील सामान्य माहिती आहे. ती तुमच्या औषधापेक्षा वेगळी असू शकते. कोणताही बदल करण्यापूर्वी तुमच्या डॉक्टरांना किंवा फार्मासिस्टला विचारा.",
    disclaimerByHand: "ही सामान्य माहिती आहे. ती तुमच्या औषधापेक्षा वेगळी असू शकते. कोणताही बदल करण्यापूर्वी तुमच्या डॉक्टरांना किंवा फार्मासिस्टला विचारा.",
    noInfoAbout: (medicine) => `${medicine} बद्दल माझ्याकडे खात्रीशीर माहिती नाही. कृपया तुमच्या फार्मासिस्टचा सल्ला घ्या.`,
    unavailable: "मला आत्ता औषधाची माहिती पाहता येत नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा, किंवा तुमच्या फार्मासिस्टला विचारा.",
  },
  "te-IN": {
    uses: (medicine, list) => `${medicine} సాధారణంగా వీటి కోసం వాడతారు: ${list}.`,
    sideEffects: (medicine, list) => `${medicine} వల్ల కలిగే అవకాశం ఉన్న దుష్ప్రభావాలు: ${list}.`,
    disclaimer: "ఇది అమెరికా మందుల లేబుళ్ల నుండి తీసుకున్న సాధారణ సమాచారం. ఇది మీ మందుకు వేరుగా ఉండవచ్చు. ఏదైనా మార్పు చేసే ముందు మీ డాక్టర్‌ను లేదా ఫార్మసిస్ట్‌ను అడగండి.",
    disclaimerByHand: "ఇది సాధారణ సమాచారం. ఇది మీ మందుకు వేరుగా ఉండవచ్చు. ఏదైనా మార్పు చేసే ముందు మీ డాక్టర్‌ను లేదా ఫార్మసిస్ట్‌ను అడగండి.",
    noInfoAbout: (medicine) => `${medicine} గురించి నా దగ్గర నమ్మదగిన సమాచారం లేదు. దయచేసి మీ ఫార్మసిస్ట్‌ను సంప్రదించండి.`,
    unavailable: "ప్రస్తుతం మందు సమాచారాన్ని చూడలేకపోతున్నాను. దయచేసి కొంతసేపటి తర్వాత ప్రయత్నించండి, లేదా మీ ఫార్మసిస్ట్‌ను అడగండి.",
  },
  "kn-IN": {
    uses: (medicine, list) => `${medicine} ಅನ್ನು ಸಾಮಾನ್ಯವಾಗಿ ಇವುಗಳಿಗೆ ಬಳಸಲಾಗುತ್ತದೆ: ${list}.`,
    sideEffects: (medicine, list) => `${medicine} ನ ಸಂಭವನೀಯ ಅಡ್ಡಪರಿಣಾಮಗಳು: ${list}.`,
    disclaimer: "ಇದು ಅಮೆರಿಕದ ಔಷಧ ಲೇಬಲ್‌ಗಳಿಂದ ಪಡೆದ ಸಾಮಾನ್ಯ ಮಾಹಿತಿ. ಇದು ನಿಮ್ಮ ಔಷಧಕ್ಕಿಂತ ಭಿನ್ನವಾಗಿರಬಹುದು. ಯಾವುದೇ ಬದಲಾವಣೆ ಮಾಡುವ ಮೊದಲು ನಿಮ್ಮ ವೈದ್ಯರನ್ನು ಅಥವಾ ಔಷಧಿಕಾರರನ್ನು ಕೇಳಿ.",
    disclaimerByHand: "ಇದು ಸಾಮಾನ್ಯ ಮಾಹಿತಿ. ಇದು ನಿಮ್ಮ ಔಷಧಕ್ಕಿಂತ ಭಿನ್ನವಾಗಿರಬಹುದು. ಯಾವುದೇ ಬದಲಾವಣೆ ಮಾಡುವ ಮೊದಲು ನಿಮ್ಮ ವೈದ್ಯರನ್ನು ಅಥವಾ ಔಷಧಿಕಾರರನ್ನು ಕೇಳಿ.",
    noInfoAbout: (medicine) => `${medicine} ಬಗ್ಗೆ ನನ್ನ ಬಳಿ ನಂಬಲರ್ಹ ಮಾಹಿತಿ ಇಲ್ಲ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಔಷಧಿಕಾರರನ್ನು ಸಂಪರ್ಕಿಸಿ.`,
    unavailable: "ಈಗ ಔಷಧದ ಮಾಹಿತಿಯನ್ನು ನೋಡಲು ಆಗುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ನಿಮ್ಮ ಔಷಧಿಕಾರರನ್ನು ಕೇಳಿ.",
  },
  "gu-IN": {
    uses: (medicine, list) => `${medicine} સામાન્ય રીતે આ માટે વપરાય છે: ${list}.`,
    sideEffects: (medicine, list) => `${medicine} ની સંભવિત આડઅસરો: ${list}.`,
    disclaimer: "આ અમેરિકન દવાના લેબલમાંથી લીધેલી સામાન્ય માહિતી છે. તે તમારી દવાથી અલગ હોઈ શકે છે. કોઈ પણ ફેરફાર કરતા પહેલાં તમારા ડૉક્ટર અથવા ફાર્માસિસ્ટને પૂછો.",
    disclaimerByHand: "આ સામાન્ય માહિતી છે. તે તમારી દવાથી અલગ હોઈ શકે છે. કોઈ પણ ફેરફાર કરતા પહેલાં તમારા ડૉક્ટર અથવા ફાર્માસિસ્ટને પૂછો.",
    noInfoAbout: (medicine) => `${medicine} વિશે મારી પાસે ભરોસાપાત્ર માહિતી નથી. કૃપા કરીને તમારા ફાર્માસિસ્ટની સલાહ લો.`,
    unavailable: "હું અત્યારે દવાની માહિતી જોઈ શકતો નથી. કૃપા કરીને થોડી વાર પછી પ્રયત્ન કરો, અથવા તમારા ફાર્માસિસ્ટને પૂછો.",
  },
  "pa-IN": {
    uses: (medicine, list) => `${medicine} ਆਮ ਤੌਰ 'ਤੇ ਇਨ੍ਹਾਂ ਲਈ ਵਰਤੀ ਜਾਂਦੀ ਹੈ: ${list}।`,
    sideEffects: (medicine, list) => `${medicine} ਦੇ ਸੰਭਾਵਿਤ ਮਾੜੇ ਪ੍ਰਭਾਵ: ${list}।`,
    disclaimer: "ਇਹ ਅਮਰੀਕੀ ਦਵਾਈਆਂ ਦੇ ਲੇਬਲਾਂ ਤੋਂ ਲਈ ਗਈ ਆਮ ਜਾਣਕਾਰੀ ਹੈ। ਇਹ ਤੁਹਾਡੀ ਦਵਾਈ ਤੋਂ ਵੱਖਰੀ ਹੋ ਸਕਦੀ ਹੈ। ਕੋਈ ਵੀ ਬਦਲਾਅ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਆਪਣੇ ਡਾਕਟਰ ਜਾਂ ਫਾਰਮਾਸਿਸਟ ਨੂੰ ਪੁੱਛੋ।",
    disclaimerByHand: "ਇਹ ਆਮ ਜਾਣਕਾਰੀ ਹੈ। ਇਹ ਤੁਹਾਡੀ ਦਵਾਈ ਤੋਂ ਵੱਖਰੀ ਹੋ ਸਕਦੀ ਹੈ। ਕੋਈ ਵੀ ਬਦਲਾਅ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਆਪਣੇ ਡਾਕਟਰ ਜਾਂ ਫਾਰਮਾਸਿਸਟ ਨੂੰ ਪੁੱਛੋ।",
    noInfoAbout: (medicine) => `ਮੇਰੇ ਕੋਲ ${medicine} ਬਾਰੇ ਭਰੋਸੇਯੋਗ ਜਾਣਕਾਰੀ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੇ ਫਾਰਮਾਸਿਸਟ ਦੀ ਸਲਾਹ ਲਓ।`,
    unavailable: "ਮੈਂ ਹੁਣੇ ਦਵਾਈ ਦੀ ਜਾਣਕਾਰੀ ਨਹੀਂ ਦੇਖ ਸਕਦਾ। ਕਿਰਪਾ ਕਰਕੇ ਥੋੜ੍ਹੀ ਦੇਰ ਬਾਅਦ ਕੋਸ਼ਿਸ਼ ਕਰੋ, ਜਾਂ ਆਪਣੇ ਫਾਰਮਾਸਿਸਟ ਨੂੰ ਪੁੱਛੋ।",
  },
  "ml-IN": {
    uses: (medicine, list) => `${medicine} സാധാരണയായി ഇവയ്ക്കാണ് ഉപയോഗിക്കുന്നത്: ${list}.`,
    sideEffects: (medicine, list) => `${medicine} മരുന്നിന്റെ സാധ്യമായ പാർശ്വഫലങ്ങൾ: ${list}.`,
    disclaimer: "ഇത് അമേരിക്കൻ മരുന്ന് ലേബലുകളിൽ നിന്നുള്ള പൊതുവായ വിവരമാണ്. ഇത് നിങ്ങളുടെ മരുന്നിൽ നിന്ന് വ്യത്യസ്തമാകാം. എന്തെങ്കിലും മാറ്റം വരുത്തുന്നതിന് മുമ്പ് ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ചോദിക്കുക.",
    disclaimerByHand: "ഇത് പൊതുവായ വിവരമാണ്. ഇത് നിങ്ങളുടെ മരുന്നിൽ നിന്ന് വ്യത്യസ്തമാകാം. എന്തെങ്കിലും മാറ്റം വരുത്തുന്നതിന് മുമ്പ് ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ചോദിക്കുക.",
    noInfoAbout: (medicine) => `${medicine} എന്നതിനെക്കുറിച്ച് എന്റെ പക്കൽ വിശ്വസനീയമായ വിവരങ്ങളില്ല. ദയവായി നിങ്ങളുടെ ഫാർമസിസ്റ്റിനെ സമീപിക്കുക.`,
    unavailable: "ഇപ്പോൾ മരുന്നിന്റെ വിവരങ്ങൾ നോക്കാൻ കഴിയുന്നില്ല. ദയവായി അൽപ്പസമയം കഴിഞ്ഞ് ശ്രമിക്കുക, അല്ലെങ്കിൽ ഫാർമസിസ്റ്റിനോട് ചോദിക്കുക.",
  },
  "od-IN": {
    uses: (medicine, list) => `${medicine} ସାଧାରଣତଃ ଏଗୁଡ଼ିକ ପାଇଁ ବ୍ୟବହାର ହୁଏ: ${list}।`,
    sideEffects: (medicine, list) => `${medicine}ର ସମ୍ଭାବ୍ୟ ପାର୍ଶ୍ୱ ପ୍ରତିକ୍ରିୟା: ${list}।`,
    disclaimer: "ଏହା ଆମେରିକୀୟ ଔଷଧ ଲେବଲରୁ ନିଆଯାଇଥିବା ସାଧାରଣ ସୂଚନା। ଏହା ଆପଣଙ୍କ ଔଷଧଠାରୁ ଭିନ୍ନ ହୋଇପାରେ। କୌଣସି ପରିବର୍ତ୍ତନ କରିବା ପୂର୍ବରୁ ଆପଣଙ୍କ ଡାକ୍ତର କିମ୍ବା ଫାର୍ମାସିଷ୍ଟଙ୍କୁ ପଚାରନ୍ତୁ।",
    disclaimerByHand: "ଏହା ସାଧାରଣ ସୂଚନା। ଏହା ଆପଣଙ୍କ ଔଷଧଠାରୁ ଭିନ୍ନ ହୋଇପାରେ। କୌଣସି ପରିବର୍ତ୍ତନ କରିବା ପୂର୍ବରୁ ଆପଣଙ୍କ ଡାକ୍ତର କିମ୍ବା ଫାର୍ମାସିଷ୍ଟଙ୍କୁ ପଚାରନ୍ତୁ।",
    noInfoAbout: (medicine) => `${medicine} ବିଷୟରେ ମୋ ପାଖରେ ନିର୍ଭରଯୋଗ୍ୟ ସୂଚନା ନାହିଁ। ଦୟାକରି ଆପଣଙ୍କ ଫାର୍ମାସିଷ୍ଟଙ୍କ ପରାମର୍ଶ ନିଅନ୍ତୁ।`,
    unavailable: "ମୁଁ ଏବେ ଔଷଧ ସୂଚନା ଦେଖିପାରୁନାହିଁ। ଦୟାକରି କିଛି ସମୟ ପରେ ଚେଷ୍ଟା କରନ୍ତୁ, କିମ୍ବା ଆପଣଙ୍କ ଫାର୍ମାସିଷ୍ଟଙ୍କୁ ପଚାରନ୍ତୁ।",
  },
};

export const lookupCopy = (language: Language): LookupCopy => COPY[language];
