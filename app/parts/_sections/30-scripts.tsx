import { Section } from "../_components/Section";

// "Take one tablet after food" in the eleven languages.
const SAMPLES = [
  { code: "en", language: "English", sample: "Take one tablet after food" },
  { code: "hi", language: "Hindi", sample: "खाने के बाद एक गोली लें" },
  { code: "bn", language: "Bengali", sample: "খাওয়ার পরে একটি ট্যাবলেট খান" },
  { code: "mr", language: "Marathi", sample: "जेवणानंतर एक गोळी घ्या" },
  { code: "ta", language: "Tamil", sample: "உணவுக்குப் பிறகு ஒரு மாத்திரை எடுத்துக்கொள்ளுங்கள்" },
  { code: "te", language: "Telugu", sample: "భోజనం తర్వాత ఒక మాత్ర వేసుకోండి" },
  { code: "kn", language: "Kannada", sample: "ಊಟದ ನಂತರ ಒಂದು ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಿ" },
  { code: "gu", language: "Gujarati", sample: "જમ્યા પછી એક ગોળી લો" },
  { code: "pa", language: "Punjabi", sample: "ਖਾਣੇ ਤੋਂ ਬਾਅਦ ਇੱਕ ਗੋਲੀ ਲਓ" },
  { code: "ml", language: "Malayalam", sample: "ഭക്ഷണത്തിന് ശേഷം ഒരു ഗുളിക കഴിക്കുക" },
  // "od" is the app's code (od-IN); "or" is the one browsers know for Odia.
  { code: "od", tag: "or", language: "Odia", sample: "ଖାଇବା ପରେ ଗୋଟିଏ ବଟିକା ନିଅନ୍ତୁ" },
];

export default function Scripts() {
  return (
    <Section title="Languages">
      {SAMPLES.map(({ code, tag = code, language, sample }) => (
        <div key={code} data-testid={`script-${code}`} className="min-w-0">
          <span className="text-safety text-ink-secondary">{language}</span>
          <p lang={tag} className="text-screen break-words">
            {sample}
          </p>
          <p lang={tag} className="text-body break-words">
            {sample}
          </p>
        </div>
      ))}
    </Section>
  );
}
