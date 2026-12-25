export const micOffStatus = {
  headline: "Your microphone is off",
  sentence: "Allow it in your browser settings to ask by voice. You can still type, and hear every answer.",
  primary: "Try again",
  secondary: "Type instead",
} as const;

// Recording a question.
export const voice = {
  listening: "Listening",
  level: "Microphone voice level",
  cancel: "Cancel recording",
  notHeard: "I could not hear that. Please try again.",
  unavailable: "Voice transcription is unavailable. You can type your question instead.",
} as const;
