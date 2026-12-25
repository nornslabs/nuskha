import type { Language } from "@/lib/records";

type AskCopy = { refusal: string; clarify: string; notHeard: string; urgent: string };

const COPY: Partial<Record<Language, AskCopy>> = {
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
};

const ENGLISH_FALLBACK = COPY["en-IN"]!;

export function askCopy(language: Language): AskCopy {
  return COPY[language] ?? ENGLISH_FALLBACK;
}
