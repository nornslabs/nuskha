// The landing page at /.
export const landing = {
  title: "Nuskha: Read aloud in your language, called to any phone",
  pictureAlt: "Nuskha: your prescription explained aloud in your language, with daily calls to any keypad phone.",
  header: {
    links: "Page sections",
    example: "Example",
    how: "How it works",
    privacy: "Privacy",
    dashboard: "Dashboard",
  },
  install: "Install app",
  hero: {
    headline: "Your prescription, spoken aloud.",
    text: "A voice-first app for every home. Scan once to hear every medicine in your language, and send daily reminder calls to any basic keypad phone.",
    seeExample: "See an example",
    note: "Works on smartphones, computers, and keypad phones. No app store needed.",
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
    text: "Voice-first from the first tap. One dot for each tablet, spoken aloud in 11 Indian languages, with daily reminder calls that work on any keypad phone. When something isn't clear, Nuskha tells you. It never guesses.",
    day: "Day",
    daysNotClear: "Days not clear. Ask your pharmacist.",
  },
  how: {
    headline: ["Touch a word.", "Hear what it means."],
    text: "Pick anything on the paper and Nuskha reads out the plain version in your language. No smartphone needed for your parents' daily calls. Nuskha rings any keypad phone.",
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
    { fact: "Keypad phone", detail: "Voice reminder & family alert calls work on any basic phone" },
    { fact: "Voice-first", detail: "Spoken aloud in 11 Indian languages, no reading required" },
    { fact: "24 hours", detail: "Then your photo is deleted" },
    { fact: "Family", detail: "Send the audio home & stay updated on missed doses" },
  ],
  keep: {
    headline: "Made for your phone. Built to reach theirs.",
    text: "Install Nuskha on your smartphone or computer to scan and share. Parents answer daily voice reminders on any keypad phone, with no internet or app needed on their side.",
  },
} as const;
