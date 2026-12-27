export const medicine = {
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
} as const;

// Hearing a prescription.
export const explanation = {
  playAll: "Play all",
  readSlowly: "Read slowly",
  stop: "Stop",
  loadingAudio: "Loading audio…",
  audioFailed: "Audio did not load. Try again.",
  retryAudio: "Retry audio",
  notReady: "The explanation is not ready yet.",
} as const;

// The panel beside the chat on a large screen (R8.3).
export const panel = {
  label: "Prescription",
  everyDay: "Every day",
  /** Medicines the paper gives no times for (R8.4). */
  other: "Other",
  nothing: "Nothing",
  photoDeleted: "Photo deleted for your privacy",
  // Run on after a medicine's name: "Metformin, 2 tablets, after food".
  amount: (amount: string, unit: string, plural: boolean) => `, ${amount} ${unit}${plural ? "s" : ""}`,
  also: (text: string) => `, ${text.toLowerCase()}`,
} as const;

// The Medicines screen.
export const medicines = {
  count: (count: number) => (count === 1 ? "1 medicine" : `${count} medicines`),
  forPerson: (person: string) => `For ${person}`,
  paper: "From your paper",
  unsureLine: ", please confirm",
  noneHint: "Take another photo and check that every medicine line can be seen.",
  sendToFamily: "Send to family",
  tools: "Tools",
  callMe: "Set reminder",
  uploadAnother: "Add another prescription",
  answerMode: "Answer mode",
  languageLabel: "Language",
  comparisonHeading: "Compared with earlier prescription",
  hearComparison: "Hear comparison",
  earlierPrescription: "Earlier prescription",
  prescriptionMedicines: (n: number) => `Medicines on Prescription #${n}`,
  call: {
    button: "Set reminder",
    callNow: "Call now",
    save: "Save",
    cancel: "Cancel",
    edit: "Edit",
    turnOff: "Turn off",
    turnOn: "Turn on",
    reminderOff: "Reminder off",
    saving: "Saving…",
    saveFailed: "Could not save reminder.",
    reminderSet: (times: string, days?: number | null) =>
      days ? `Reminders set for ${times} (${days} days)` : `Reminders set for ${times}`,
    calling: "Calling your phone…",
    placed: "Call placed. Answer your phone.",
    failed: "Could not place call just now.",
  },
  stripCheck: {
    button: "Check medicine strip",
    checking: "Checking strip…",
    question: "Check this medicine strip",
    photoAlt: "Uploaded medicine strip",
    failed: "Could not check this strip just now.",
    matched: (name: string) => `Matched: ${name}`,
    notOnPrescription: (name: string) => `Not on prescription: ${name}`,
    unclear: "Could not read strip clearly",
  },
} as const;
