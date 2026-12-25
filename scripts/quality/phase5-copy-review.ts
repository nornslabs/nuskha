import { fixedExplanation } from "@/lib/explain/fallback";
import { SAFETY_LINE_BY_LANGUAGE } from "@/lib/explain/copy";
import type { Language, Medicine } from "@/lib/records";

const languages: Language[] = [
  "en-IN", "hi-IN", "bn-IN", "mr-IN", "ta-IN", "te-IN", "kn-IN", "gu-IN", "pa-IN", "ml-IN", "od-IN",
];

const sampleMedicine: Medicine = {
  name: { value: "Sample medicine", state: "ok" },
  genericName: { value: null, state: "missing" },
  strength: { value: "40 mg", state: "ok" },
  form: { value: "tablet", state: "ok" },
  dose: { value: "1", state: "check" },
  frequency: { value: "1-0-1", state: "ok" },
  timesPerDay: { value: 2, state: "ok" },
  boxes: { value: [1, 0, 1], state: "ok" },
  whenNeeded: { value: false, state: "ok" },
  foodTiming: { value: "after", state: "ok" },
  days: { value: null, state: "missing" },
  otherInstructions: { value: null, state: "missing" },
  originalLine: { value: "Sample medicine 40 mg; dose unclear; 1-0-1; duration missing", state: "ok" },
  spokenSentence: null,
  clipPath: null,
};

console.log("# Generated Phase 5 fixed explanation copy review packet\n");
console.log("Review every section with a native speaker. The sample uses one checked strength, one unclear dose, and a missing duration and instruction.\n");
for (const language of languages) {
  const explanation = fixedExplanation([sampleMedicine], language);
  console.log(`## ${language}\n`);
  console.log(`**Summary:** ${explanation.summary}\n`);
  console.log(`**Medicine fallback:** ${explanation.medicines[0].sentence}\n`);
  console.log(`**Safety line:** ${SAFETY_LINE_BY_LANGUAGE[language]}\n`);
  console.log("**Native-speaker decision:** pending\n");
  console.log("**Corrections / notes:** pending\n");
}
