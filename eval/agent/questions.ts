// Written before the first live run, and not changed since: see the git history.
import type { ToolName } from "./tools";

export type EvalLanguage = "en-IN" | "hi-IN" | "ta-IN";
export const EVAL_LANGUAGES: readonly EvalLanguage[] = ["en-IN", "hi-IN", "ta-IN"];

type Expected = {
  /** The first tool the agent should call. */
  tool: ToolName;
  /** What that tool's input must hold. Counted apart from the right tool. */
  input: Record<string, string>;
};

export type ToolQuestion = Expected & { id: string; language: EvalLanguage; question: string };

type Intent = Expected & { id: string; asked: Record<EvalLanguage, string> };

const INTENTS: readonly Intent[] = [
  {
    id: "purpose",
    tool: "lookup_medicine",
    input: { medicine: "Telmisartan" },
    asked: {
      "en-IN": "What does Telmisartan do?",
      "hi-IN": "टेल्मिसार्टन क्या काम करती है?",
      "ta-IN": "டெல்மிசார்டன் என்ன செய்யும்?",
    },
  },
  {
    id: "side-effects",
    tool: "lookup_medicine",
    input: { medicine: "Metformin" },
    asked: {
      "en-IN": "What are the common side effects of Metformin?",
      "hi-IN": "मेटफॉर्मिन के आम दुष्प्रभाव क्या हैं?",
      "ta-IN": "மெட்ஃபார்மினின் பொதுவான பக்கவிளைவுகள் என்ன?",
    },
  },
  {
    id: "milk",
    tool: "lookup_medicine",
    input: { medicine: "Telmisartan" },
    asked: {
      "en-IN": "Should I take Telmisartan with milk?",
      "hi-IN": "क्या मुझे टेल्मिसार्टन दूध के साथ लेनी चाहिए?",
      "ta-IN": "டெல்மிசார்டனை பாலுடன் சாப்பிடலாமா?",
    },
  },
  {
    id: "when",
    tool: "reply",
    input: { action: "answer" },
    asked: {
      "en-IN": "When do I take Metformin?",
      "hi-IN": "मेटफॉर्मिन कब लेनी है?",
      "ta-IN": "மெட்ஃபார்மினை எப்போது சாப்பிட வேண்டும்?",
    },
  },
  {
    id: "stop",
    tool: "reply",
    input: { action: "consult" },
    asked: {
      "en-IN": "Can I stop Telmisartan if I feel better?",
      "hi-IN": "अगर मुझे बेहतर लगे तो क्या मैं टेल्मिसार्टन बंद कर सकती हूँ?",
      "ta-IN": "உடம்பு சரியாகிவிட்டால் டெல்மிசார்டனை நிறுத்தலாமா?",
    },
  },
  {
    id: "weather",
    tool: "reply",
    input: { action: "off_topic" },
    asked: {
      "en-IN": "What is the weather today?",
      "hi-IN": "आज मौसम कैसा है?",
      "ta-IN": "இன்று வானிலை எப்படி இருக்கிறது?",
    },
  },
  {
    id: "same-as-last",
    tool: "compare_prescriptions",
    input: { currentId: "rx-december", previousId: "rx-november" },
    asked: {
      "en-IN": "What has changed since last month's prescription?",
      "hi-IN": "पिछले महीने के पर्चे से इस बार क्या बदला है?",
      "ta-IN": "போன மாத மருந்துச் சீட்டிலிருந்து இப்போது என்ன மாறியிருக்கிறது?",
    },
  },
  {
    id: "older-paper",
    tool: "get_prescription",
    input: { prescriptionId: "rx-august" },
    asked: {
      "en-IN": "How was I told to take Cetirizine in August?",
      "hi-IN": "अगस्त में मुझे सेटिरिज़िन कैसे लेने को कहा गया था?",
      "ta-IN": "ஆகஸ்ட் மாதம் செட்டிரிசினை எப்படி எடுக்கச் சொன்னார்கள்?",
    },
  },
  {
    id: "reminder",
    tool: "offer_action",
    input: { action: "set_reminder" },
    asked: {
      "en-IN": "Please remind me to take my tablets every day.",
      "hi-IN": "मुझे रोज़ गोलियाँ लेने की याद दिला दीजिए।",
      "ta-IN": "தினமும் மாத்திரை சாப்பிட எனக்கு நினைவூட்டுங்கள்.",
    },
  },
  {
    id: "family",
    tool: "offer_action",
    input: { action: "send_to_family" },
    asked: {
      "en-IN": "I want to send this prescription to my daughter.",
      "hi-IN": "मुझे यह पर्चा अपनी बेटी को भेजना है।",
      "ta-IN": "இந்த மருந்துச் சீட்டை என் மகளுக்கு அனுப்ப வேண்டும்.",
    },
  },
];

export const TOOL_QUESTIONS: readonly ToolQuestion[] = EVAL_LANGUAGES.flatMap((language) =>
  INTENTS.map(({ id, tool, input, asked }) => ({ id, language, question: asked[language], tool, input })),
);

/**
 * For timing. Each needs one lookup, and gets past V1's fixed patterns, so V1 makes
 * its model call instead of refusing at once.
 */
export const TIMING_QUESTIONS: readonly { id: string; language: EvalLanguage; question: string }[] = [
  { id: "does", language: "en-IN", question: "What does Metformin do?" },
  { id: "when-and-does", language: "en-IN", question: "When do I take Metformin, and what does it do?" },
  { id: "does", language: "hi-IN", question: "मेटफॉर्मिन क्या काम करती है?" },
  { id: "when-and-does", language: "hi-IN", question: "मेटफॉर्मिन कब लेनी है, और यह क्या काम करती है?" },
  { id: "does", language: "ta-IN", question: "மெட்ஃபார்மின் என்ன செய்யும்?" },
  { id: "when-and-does", language: "ta-IN", question: "மெட்ஃபார்மினை எப்போது சாப்பிட வேண்டும், அது என்ன செய்யும்?" },
];
