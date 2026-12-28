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
  kept: "Prescriptions stay in your account until you delete them. Clearing phone or browser storage does not remove them.",
  settings: "Settings",
  privacy: "Privacy",
  rename: "Rename",
  renameOne: (name: string) => `Rename ${name}`,
  renameTitle: "Rename prescription",
  renameLabel: "Name",
  renamePlaceholder: "e.g. Mom's BP tablets",
  renameSave: "Save",
  renameCancel: "Cancel",
  // Deleting, which is always asked about first (R3.9).
  delete: "Delete",
  deleteOne: (name: string, when: string) => `Delete ${name}, ${when}`,
  deleteOneTitle: "Delete this prescription?",
  deleteOneHint: (name: string, summary: string) => `${name}, ${summary}. This cannot be undone.`,
  keepOne: "Keep it",
  deleteAllTitle: "Delete all your prescriptions?",
  deleteAllHint:
    "Every prescription you have, with its chat, is deleted from this phone and from our server. Links you shared stop working. This cannot be undone.",
  keepAll: "Keep them",
  // The server has not deleted all of it yet.
  deleteUnfinished: {
    title: "Some prescriptions are still on our server",
    detail: "They are gone from this phone. We will delete the rest when you are online, or you can try again now.",
  },
  // An outdated copy, while it cannot be explained again (R3.17).
  otherLanguage: {
    headline: (language: string) => `This prescription is saved in ${language}`,
    sentence: (language: string) => `Choose ${language} to open it, or try again when you are online.`,
    list: "Saved prescriptions",
  },
} as const;
