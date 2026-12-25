# Error screen recordings: awaiting native speakers

The Listen button on the three error screens (R3.16) plays these. The translations were written
without a native speaker, so **none is approved yet**. English is the text on screen.

To change a sentence, edit `lib/error-speech.ts` (English: `lib/text/errors.ts`), then run
`pnpm audio:errors` with `SARVAM_API_KEY` in `.env.local` and `ffmpeg` installed. Recordings are in
`public/audio/errors/<kind>.<language>.mp3`. A reviewer should read the sentence and listen to it.

## en-IN (ishita_en_medical)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | Your photo was not sent. Check your internet connection, then try again. | |
| slow-reading | Reading is taking too long. Please wait a little, then try again. | |
| went-wrong | Something went wrong. Please try again, or take a new photo. | |

## hi-IN (ritu_hi_medical)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | आपकी फ़ोटो नहीं भेजी गई। अपना इंटरनेट जाँचें, फिर दोबारा कोशिश करें। | |
| slow-reading | पढ़ने में बहुत समय लग रहा है। थोड़ा रुकें, फिर दोबारा कोशिश करें। | |
| went-wrong | कुछ गड़बड़ हो गई। दोबारा कोशिश करें, या नई फ़ोटो लें। | |

## bn-IN (roopa_bn_conversational)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | আপনার ছবি পাঠানো যায়নি। ইন্টারনেট দেখে নিন, তারপর আবার চেষ্টা করুন। | |
| slow-reading | পড়তে অনেক সময় লাগছে। একটু অপেক্ষা করুন, তারপর আবার চেষ্টা করুন। | |
| went-wrong | কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন, বা নতুন ছবি তুলুন। | |

## mr-IN (ishita_mr_conversational)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | तुमचा फोटो पाठवला गेला नाही. इंटरनेट तपासा, मग पुन्हा प्रयत्न करा. | |
| slow-reading | वाचायला खूप वेळ लागत आहे. थोडं थांबा, मग पुन्हा प्रयत्न करा. | |
| went-wrong | काहीतरी चूक झाली. पुन्हा प्रयत्न करा, किंवा नवीन फोटो घ्या. | |

## ta-IN (gokul_ta_narration)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | உங்கள் புகைப்படம் அனுப்பப்படவில்லை. இணையத்தைச் சரிபார்த்து, மீண்டும் முயலுங்கள். | |
| slow-reading | படிக்க அதிக நேரம் ஆகிறது. சிறிது காத்திருந்து, மீண்டும் முயலுங்கள். | |
| went-wrong | ஏதோ தவறு நடந்தது. மீண்டும் முயலுங்கள், அல்லது புதிய புகைப்படம் எடுங்கள். | |

## te-IN (kavitha_te_conversation)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | మీ ఫోటో పంపబడలేదు. ఇంటర్నెట్ చూసుకుని, మళ్ళీ ప్రయత్నించండి. | |
| slow-reading | చదవడానికి చాలా సమయం పడుతోంది. కొంచెం ఆగి, మళ్ళీ ప్రయత్నించండి. | |
| went-wrong | ఏదో తప్పు జరిగింది. మళ్ళీ ప్రయత్నించండి, లేదా కొత్త ఫోటో తీయండి. | |

## kn-IN (chaitra_kn_conversation)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | ನಿಮ್ಮ ಫೋಟೋ ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ನೋಡಿ, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ. | |
| slow-reading | ಓದಲು ತುಂಬಾ ಸಮಯ ಆಗುತ್ತಿದೆ. ಸ್ವಲ್ಪ ಕಾದು, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ. | |
| went-wrong | ಏನೋ ತಪ್ಪಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಹೊಸ ಫೋಟೋ ತೆಗೆಯಿರಿ. | |

## gu-IN (pooja_gu_conversational)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | તમારો ફોટો મોકલાયો નથી. ઇન્ટરનેટ તપાસો, પછી ફરી પ્રયાસ કરો. | |
| slow-reading | વાંચવામાં ઘણો સમય લાગે છે. થોડી રાહ જુઓ, પછી ફરી પ્રયાસ કરો. | |
| went-wrong | કંઈક ખોટું થયું. ફરી પ્રયાસ કરો, અથવા નવો ફોટો લો. | |

## pa-IN (anand_pa_conversation)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | ਤੁਹਾਡੀ ਫੋਟੋ ਨਹੀਂ ਭੇਜੀ ਗਈ। ਇੰਟਰਨੈੱਟ ਵੇਖੋ, ਫਿਰ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ। | |
| slow-reading | ਪੜ੍ਹਨ ਵਿੱਚ ਬਹੁਤ ਸਮਾਂ ਲੱਗ ਰਿਹਾ ਹੈ। ਥੋੜ੍ਹਾ ਰੁਕੋ, ਫਿਰ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ। | |
| went-wrong | ਕੁਝ ਗਲਤ ਹੋ ਗਿਆ। ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ, ਜਾਂ ਨਵੀਂ ਫੋਟੋ ਲਓ। | |

## ml-IN (sreejith_ml_customer)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | നിങ്ങളുടെ ഫോട്ടോ അയച്ചില്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക. | |
| slow-reading | വായിക്കാൻ കൂടുതൽ സമയം എടുക്കുന്നു. അല്പം കാത്തിരുന്ന് വീണ്ടും ശ്രമിക്കുക. | |
| went-wrong | എന്തോ കുഴപ്പം പറ്റി. വീണ്ടും ശ്രമിക്കുക, അല്ലെങ്കിൽ പുതിയ ഫോട്ടോ എടുക്കുക. | |

## od-IN (ipsita_or_customer)

| Screen | Sentence | Approved by |
|---|---|---|
| upload-failed | ଆପଣଙ୍କ ଫଟୋ ପଠାଯାଇନାହିଁ। ଇଣ୍ଟରନେଟ୍ ଦେଖନ୍ତୁ, ତାପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ। | |
| slow-reading | ପଢ଼ିବାରେ ବହୁତ ସମୟ ଲାଗୁଛି। ଟିକେ ଅପେକ୍ଷା କରନ୍ତୁ, ତାପରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ। | |
| went-wrong | କିଛି ଭୁଲ ହୋଇଗଲା। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ, କିମ୍ବା ନୂଆ ଫଟୋ ନିଅନ୍ତୁ। | |
