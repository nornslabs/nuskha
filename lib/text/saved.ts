// Saved prescriptions (#51).
export const saved = {
  title: "Your prescriptions",
  today: "Today",
  earlier: "Earlier",
  yesterday: "Yesterday",
  unnamed: "Prescription",
  toConfirm: (count: number) => `${count} to confirm`,
  none: "No saved prescriptions yet",
  noneHint: "Prescriptions you add are kept here.",
  deviceOnly: "Prescriptions are saved on this device only. Clearing phone or browser storage removes them.",
  settings: "Settings",
  privacy: "Privacy",
  // Deleting, which is always asked about first (R3.9).
  delete: "Delete",
  deleteOne: (name: string, when: string) => `Delete ${name}, ${when}`,
  deleteOneTitle: "Delete this prescription?",
  deleteOneHint: (name: string, summary: string) => `${name}, ${summary}. This cannot be undone.`,
  keepOne: "Keep it",
  deleteAllTitle: "Delete all your prescriptions?",
  deleteAllHint:
    "Every saved prescription, and the one you have open, is removed from this phone. This cannot be undone.",
  keepAll: "Keep them",
  // A copy in another language, while it cannot be explained again (R3.17).
  otherLanguage: {
    headline: (language: string) => `This prescription is saved in ${language}`,
    sentence: (language: string) => `Choose ${language} to open it, or try again when you are online.`,
    list: "Saved prescriptions",
  },
} as const;
