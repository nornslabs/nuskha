export const privacy = {
  headline: "What happens to your prescription",
  // P1, P2, S1 and S3 of the product rules, in plain words.
  promises: {
    photo: { title: "Your photo is deleted in 24 hours", detail: "It is used only to read your medicines." },
    audio: { title: "Shared audio closes in 48 hours", detail: "The link never shows the photo or the text." },
    written: {
      title: "Nuskha only says what is written",
      detail: "If something is unclear, it tells you to ask your pharmacist.",
    },
    dose: { title: "It never changes a dose", detail: "It does not diagnose, or suggest starting or stopping a medicine." },
  },
  deleteAll: "Delete all my prescriptions",
} as const;
