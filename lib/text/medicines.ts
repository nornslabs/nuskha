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

export const explanation = {
  notClear: "Not clear",
  pleaseConfirm: "Please confirm",
  playAll: "Play all",
  stop: "Stop",
  speakingSpeed: "Speaking speed",
  slow: "Slow",
  normal: "Normal",
  fast: "Fast",
  summary: "Summary",
  safety: "Safety",
  playSummary: "Play summary",
  playing: "Playing",
  retryAudio: "Retry audio",
  audioFailed: "Audio did not load. Try again.",
  playSafety: "Play safety line",
  prescriptionExplanation: "Prescription explanation",
  playMedicine: (medicine: string | null, index: number) => `Play ${medicine ?? `medicine ${index + 1}`}`,
  notReady: "The explanation is not ready yet.",
  speedLabel: "Speaking speed",
} as const;

// The Medicines screen.
export const medicines = {} as const;
