export const micOffStatus = {
  headline: "Your microphone is off",
  sentence: "Allow it in your browser settings to ask by voice. You can still type, and hear every answer.",
  primary: "Try again",
  secondary: "Type instead",
} as const;

// Recording a question.
export const voice = {
  recording: "Recording. Tap the mic to send, or cancel. It stops and sends at 28 seconds.",
  level: "Microphone voice level",
  stopAndSend: "Stop and send",
  cancel: "Cancel recording",
  notHeard: "I could not hear that. Please try again.",
  unavailable: "Voice transcription is unavailable. You can type your question instead.",
  micOffTitle: "Microphone is off",
  micOff: "Microphone is off. You can still type and send your question.",
} as const;
