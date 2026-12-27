// The landing page at /. Exact words from docs/specs/11-landing-page.md.
export const landing = {
  title: "Nuskha: your prescription, in plain words",
  pictureAlt: "Nuskha: your prescription, in plain words. One handwritten line for Metformin, explained.",
  header: {
    links: "Page sections",
    example: "Example",
    how: "How it works",
    privacy: "Privacy",
  },
  install: "Install app",
  hero: {
    headline: "Your prescription, in plain words",
    text: "Take a photo. Nuskha explains every medicine in your language, and reads it to you.",
    seeExample: "See an example",
    note: "For phone and computer. No app store needed.",
    card: "Example: one line of a prescription, explained",
    onPaper: "On the paper",
    // Before the days: "After food, 30 days".
    food: (food: string) => `${food},`,
    spoken: "Take one tablet in the morning and one at night, after food, for 30 days.",
    question: "How many days?",
    answer: "30 days.",
  },
  languages: "Languages",
  example: {
    headline: ["Three lines of handwriting.", "Thirty days of medicine."],
    text: "What those lines ask you to take, one dot for each tablet. When something isn't clear, Nuskha tells you. It never guesses.",
    day: "Day",
    daysNotClear: "Days not clear. Ask your pharmacist.",
  },
  how: {
    headline: ["Touch a word.", "See what it means."],
    text: "Pick anything on the paper and Nuskha shows you the plain version. If it can't read something, it says so.",
    paper: "The prescription, as written",
    daysNotClear: "Days not clear",
  },
  // The sample medicines, and their words on the paper. `written` is the handwriting,
  // `meaning` is what a picked word says, and `times.short` is the same in the box.
  // A value the paper does not give is null (S1).
  medicines: {
    pantoprazole: {
      name: "Pantoprazole",
      strength: "40 mg",
      paper: {
        name: { written: "Pantoprazole 40", meaning: "Pantoprazole, 40 mg" },
        times: { written: "1-0-0", meaning: "One tablet in the morning", short: "Morning" },
        food: { written: "BF", meaning: "Take it before food" },
        days: { written: "× 15 d", meaning: "For 15 days" },
      },
    },
    metformin: {
      name: "Metformin",
      strength: "500 mg",
      paper: {
        name: { written: "Metformin 500", meaning: "Metformin, 500 mg" },
        times: { written: "1-0-1", meaning: "One in the morning, one at night", short: "Morning and night" },
        food: { written: "PC", meaning: "Take it after food" },
        days: { written: "× 30 d", meaning: "For 30 days" },
      },
    },
    telmisartan: {
      name: "Telmisartan",
      strength: "40 mg",
      paper: {
        name: { written: "Telmisartan 40", meaning: "Telmisartan, 40 mg" },
        times: { written: "1-0-0", meaning: "One tablet in the morning", short: "Morning" },
        food: null,
        days: { written: "× ~~", meaning: "Not clear. Ask your pharmacist" },
      },
    },
  },
  facts: [
    { fact: "24 hours", detail: "Then your photo is deleted" },
    { fact: "No password", detail: "Sign in with your email" },
    { fact: "Offline", detail: "Saved prescriptions still open and play" },
    { fact: "Family", detail: "Send the audio to someone at home" },
  ],
  keep: {
    headline: "Keep Nuskha on your phone",
    text: "It installs from this page and opens like any other app. It works on your computer too.",
  },
} as const;
