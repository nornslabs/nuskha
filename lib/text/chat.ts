export const conversation = {
  // Read out before a message, so the speaker is not shown by place and colour alone.
  you: "You",
  speaker: (name: string) => `${name}: `,
  play: "Play",
  stop: "Stop",
  add: "Add",
  speak: "Speak",
  send: "Send",
  placeholder: "Ask about your prescription",
} as const;

// Questions and answers.
export const chat = {
  addFirst: "Please add your prescription first.",
  questions: "Prescription questions",
  tapToHear: "Tap Play to hear it. You can still read the answer.",
  noSpeech: "Speech is unavailable right now. You can still read the answer.",
  failed: "I could not answer just now. Please try again.",
  working: "Working…",
  typing: "Typing…",
  translatingTo: (language: string) => `Translating to ${language}…`,
  retry: "Retry",
  /** Shown under each part of an answer: where it came from. */
  sources: {
    prescription: "From your prescription",
    general: "General information",
    memory: "From your history",
  },
  checking: "Checking your prescription…",
  /** Only while the server is looking a medicine up. */
  lookingUp: "Looking it up…",
  /** Under general information. openFDA asks for this credit. */
  credit: "Data provided by the U.S. Food and Drug Administration (open.fda.gov)",
  preparingVoice: "Preparing voice answer…",
  setReminder: "Set a reminder",
  saveMemory: "Save",
  notNow: "Not now",
  addUnsupported: "Please use the prescription scan to add a document.",
  callSummary: "Call summary",
  callNotAnswered: "call not answered",
  callsHeading: (count: number) => (count === 1 ? "1 call" : `${count} calls`),
  callsShow: "Show",
  callsHide: "Hide",
  callLatest: (time: string) => `Latest: ${time}`,
  callPatient: "Reminder call",
  callFamily: "Family call",
  summaryPlay: "Play",
  summaryStop: "Stop",
  summaryClose: "Close",
  activityHeading: (count: number) => (count === 1 ? "Care activity (1)" : `Care activity (${count})`),
  activityRefresh: "Refresh",
  activityReminder: (times: string) => `Reminder call: ${times}`,
  activityRefill: (medicine: string) => `Refill requested: ${medicine}`,
  activityReading: (kind: string, value: string) => `${kind.toUpperCase()}: ${value}`,
  activityAppointment: (item: string, date: string) => `Lab test: ${item} (${date})`,
  activitySideEffect: (medicine: string, symptom: string) => `Side effect: ${medicine} (${symptom})`,
} as const;
