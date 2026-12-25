// R1.3: every piece of screen text lives here. Labels are English for now.
export const TEXT = {
  appName: "Nuskha",
  appDescription: "Your prescription, said out loud in your language.",
  // S6: fixed wording from the product rules.
  safetyLine:
    "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
  // R1.13: marks every ready-made result.
  demoLabel: "Demo",
  errors: {
    tooManyRequests: "You have made too many requests. Please wait a little and try again.",
  },
  scan: {
    wrongDocument: (document: string) => `This looks like ${document}.`,
    notPrescription: "This does not look like a prescription.",
    mixedDocument: "This photo has more than one document.",
    notSureEnough: "We could not tell if this is a prescription.",
    notSureBanner: "We are not fully sure this is a prescription. Please check the result.",
    firstPageOnly: "Only the first page of this PDF is read.",
    partialRead: "We could only read part of this prescription. Please check every line.",
    noMedicines: "No medicines were found.",
    readFailed: "We could not read this prescription. Please try again.",
  },
  medicine: {
    times: { morning: "Morning", noon: "Noon", night: "Night" },
    shortTimes: { morning: "Morn", noon: "Noon", night: "Night" },
    units: { tablet: "tablet", capsule: "capsule", dose: "dose" },
    // "Morning, 1 tablet" (R2.7).
    dot: (time: string, amount: string, unit: string, plural: boolean) =>
      `${time}, ${amount} ${unit}${plural ? "s" : ""}`,
    noDose: (time: string) => `${time}, none`,
    // What a value is called when it cannot be shown (S1).
    fields: { name: "Name", strength: "Strength", food: "Food timing", days: "Days", frequency: "How often" },
    notWritten: (field: string) => `${field} not written, ask`,
    unclear: (field: string) => `${field} unclear, ask`,
    confirm: (value: string) => `${value}, please confirm`,
    food: { Before: "Before food", After: "After food" },
    days: (count: number) => (count === 1 ? "1 day" : `${count} days`),
    timesPerDay: (count: number) => (count === 1 ? "Once a day" : `${count} times a day`),
    whenNeeded: "Only when needed",
  },
  header: {
    menu: "Menu",
    // The chosen language, until there is a way to choose one (Phase 3).
    languageName: "English",
    language: (name: string) => `Language: ${name}`,
    newPrescription: "New prescription",
  },
  home: {
    capsule: "Spin the capsule",
    headline: "Your prescription,",
    headlineFaded: "explained",
    takePhoto: "Take photo",
    upload: "Upload",
  },
  close: "Close",
  settings: {
    answers: "Answers",
    answerModes: { voice: "Voice and text", text: "Text only" },
    speed: "Speaking speed",
    speeds: { slow: "Slow", normal: "Normal", fast: "Fast" },
    textSize: "Text size",
    textSizes: { small: "Small", medium: "Medium", large: "Large" },
  },
  share: {
    title: "Send to family",
    whose: "Whose prescription is this?",
    people: { mom: "Mom", dad: "Dad", me: "Me", other: "Other" },
    send: "Send on WhatsApp",
    download: "Download audio",
    privacy: "Only the audio is sent, never the photo. The link closes after 48 hours.",
  },
  reading: {
    steps: {
      gate: "It is a prescription",
      read: "Reading the medicines",
      write: "Writing in simple words",
      record: "Recording the audio",
    },
    stepStates: { done: "done", now: "in progress", waiting: "waiting" },
  },
  // Status screens. A wrong document's headline is scan.wrongDocument.
  status: {
    notPrescription: {
      sentence:
        "Nuskha only reads prescriptions, so it never has to guess. Please photograph the page your doctor wrote.",
      primary: "Take another photo",
      secondary: "It is a prescription, read it anyway",
    },
    micOff: {
      headline: "Your microphone is off",
      sentence: "Allow it in your browser settings to ask by voice. You can still type, and hear every answer.",
      primary: "Try again",
      secondary: "Type instead",
    },
    offline: {
      headline: "You are offline",
      sentence: "Your saved prescriptions still open and play. Reading a new one needs internet.",
      primary: "Open saved prescriptions",
      secondary: "Try again",
    },
  },
  conversation: {
    // Read out before a message, so the speaker is not shown by place and colour alone.
    you: "You",
    speaker: (name: string) => `${name}: `,
    play: "Play",
    stop: "Stop",
    add: "Add",
    speak: "Speak",
    send: "Send",
    placeholder: "Ask about your prescription",
  },
  health: {
    title: "Service health",
    checking: "Checking services",
    services: { sarvam: "Sarvam", database: "Database", storage: "File storage" },
    status: { ok: "Reachable", unreachable: "Not reachable" },
  },
} as const;
