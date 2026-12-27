export const privacy = {
  headline: "What happens to your prescription",
  // P1, P2, S1 and S3 of the product rules, in plain words.
  promises: {
    photo: { title: "Your photo is deleted in 24 hours", detail: "It is used only to read your medicines." },
    kept: {
      title: "Your medicines and chat stay until you delete them",
      detail: "Your prescription is there when you sign in again. You can delete it at any time.",
    },
    audio: { title: "Family gets only the audio", detail: "The photo and the written text are never sent." },
    written: {
      title: "Nuskha only says what is written",
      detail: "If something is unclear, it tells you to ask your pharmacist.",
    },
    dose: { title: "It never changes a dose", detail: "It does not diagnose, or suggest starting or stopping a medicine." },
    memory: {
      title: "Remembered facts stay only if you save them",
      detail: "Memory is off by default. You can see, turn off, or delete any saved fact in Settings, or delete everything at once.",
    },
  },
  deleteAll: "Delete all my prescriptions",
} as const;
