// What the Listen button on each error screen says (R3.16). The recordings in
// public/audio/errors are made from these by `pnpm audio:errors`.
import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";

export const ERROR_KINDS = ["upload-failed", "slow-reading", "went-wrong"] as const;

export type ErrorKind = (typeof ERROR_KINDS)[number];

export const errorClipPath = (kind: ErrorKind, language: Language) => `/audio/errors/${kind}.${language}.mp3`;

const english = (kind: ErrorKind) => {
  const { headline, sentence } = TEXT.errors.screens[kind];
  return `${headline}. ${sentence}`;
};

/** English is what the screen says. The rest await approval: docs/quality/error-audio-review.md. */
export const ERROR_SPEECH: Record<Language, Record<ErrorKind, string>> = {
  "en-IN": {
    "upload-failed": english("upload-failed"),
    "slow-reading": english("slow-reading"),
    "went-wrong": english("went-wrong"),
  },
  "hi-IN": {
    "upload-failed": "आपकी फ़ोटो नहीं भेजी गई। अपना इंटरनेट जाँचें, फिर दोबारा कोशिश करें।",
    "slow-reading": "पढ़ने में बहुत समय लग रहा है। थोड़ा रुकें, फिर दोबारा कोशिश करें।",
    "went-wrong": "कुछ गड़बड़ हो गई। दोबारा कोशिश करें, या नई फ़ोटो लें।",
  },
  "bn-IN": {
    "upload-failed": "আপনার ছবি পাঠানো যায়নি। ইন্টারনেট দেখে নিন, তারপর আবার চেষ্টা করুন।",
    "slow-reading": "পড়তে অনেক সময় লাগছে। একটু অপেক্ষা করুন, তারপর আবার চেষ্টা করুন।",
    "went-wrong": "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন, বা নতুন ছবি তুলুন।",
  },
  "mr-IN": {
    "upload-failed": "तुमचा फोटो पाठवला गेला नाही. इंटरनेट तपासा, मग पुन्हा प्रयत्न करा.",
    "slow-reading": "वाचायला खूप वेळ लागत आहे. थोडं थांबा, मग पुन्हा प्रयत्न करा.",
    "went-wrong": "काहीतरी चूक झाली. पुन्हा प्रयत्न करा, किंवा नवीन फोटो घ्या.",
  },
  "ta-IN": {
    "upload-failed": "உங்கள் புகைப்படம் அனுப்பப்படவில்லை. இணையத்தைச் சரிபார்த்து, மீண்டும் முயலுங்கள்.",
    "slow-reading": "படிக்க அதிக நேரம் ஆகிறது. சிறிது காத்திருந்து, மீண்டும் முயலுங்கள்.",
    "went-wrong": "ஏதோ தவறு நடந்தது. மீண்டும் முயலுங்கள், அல்லது புதிய புகைப்படம் எடுங்கள்.",
  },
  "te-IN": {
    "upload-failed": "మీ ఫోటో పంపబడలేదు. ఇంటర్నెట్ చూసుకుని, మళ్ళీ ప్రయత్నించండి.",
    "slow-reading": "చదవడానికి చాలా సమయం పడుతోంది. కొంచెం ఆగి, మళ్ళీ ప్రయత్నించండి.",
    "went-wrong": "ఏదో తప్పు జరిగింది. మళ్ళీ ప్రయత్నించండి, లేదా కొత్త ఫోటో తీయండి.",
  },
  "kn-IN": {
    "upload-failed": "ನಿಮ್ಮ ಫೋಟೋ ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ನೋಡಿ, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    "slow-reading": "ಓದಲು ತುಂಬಾ ಸಮಯ ಆಗುತ್ತಿದೆ. ಸ್ವಲ್ಪ ಕಾದು, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    "went-wrong": "ಏನೋ ತಪ್ಪಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಹೊಸ ಫೋಟೋ ತೆಗೆಯಿರಿ.",
  },
  "gu-IN": {
    "upload-failed": "તમારો ફોટો મોકલાયો નથી. ઇન્ટરનેટ તપાસો, પછી ફરી પ્રયાસ કરો.",
    "slow-reading": "વાંચવામાં ઘણો સમય લાગે છે. થોડી રાહ જુઓ, પછી ફરી પ્રયાસ કરો.",
    "went-wrong": "કંઈક ખોટું થયું. ફરી પ્રયાસ કરો, અથવા નવો ફોટો લો.",
  },
  "pa-IN": {
    "upload-failed": "ਤੁਹਾਡੀ ਫੋਟੋ ਨਹੀਂ ਭੇਜੀ ਗਈ। ਇੰਟਰਨੈੱਟ ਵੇਖੋ, ਫਿਰ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    "slow-reading": "ਪੜ੍ਹਨ ਵਿੱਚ ਬਹੁਤ ਸਮਾਂ ਲੱਗ ਰਿਹਾ ਹੈ। ਥੋੜ੍ਹਾ ਰੁਕੋ, ਫਿਰ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    "went-wrong": "ਕੁਝ ਗਲਤ ਹੋ ਗਿਆ। ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ, ਜਾਂ ਨਵੀਂ ਫੋਟੋ ਲਓ।",
  },
  "ml-IN": {
    "upload-failed": "നിങ്ങളുടെ ഫോട്ടോ അയച്ചില്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.",
    "slow-reading": "വായിക്കാൻ കൂടുതൽ സമയം എടുക്കുന്നു. അല്പം കാത്തിരുന്ന് വീണ്ടും ശ്രമിക്കുക.",
    "went-wrong": "എന്തോ കുഴപ്പം പറ്റി. വീണ്ടും ശ്രമിക്കുക, അല്ലെങ്കിൽ പുതിയ ഫോട്ടോ എടുക്കുക.",
  },
  "od-IN": {
    "upload-failed": "ଆପଣଙ୍କ ଫଟୋ ପଠାଯାଇନାହିଁ। ଇଣ୍ଟରନେଟ୍ ଦେଖନ୍ତୁ, ତାପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    "slow-reading": "ପଢ଼ିବାରେ ବହୁତ ସମୟ ଲାଗୁଛି। ଟିକେ ଅପେକ୍ଷା କରନ୍ତୁ, ତାପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    "went-wrong": "କିଛି ଭୁଲ ହୋଇଗଲା। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ, କିମ୍ବା ନୂଆ ଫଟୋ ନିଅନ୍ତୁ।",
  },
};
