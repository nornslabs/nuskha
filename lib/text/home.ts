export const header = {
  menu: "Menu",
  language: (name: string) => `Language: ${name}`,
  newPrescription: "New prescription",
} as const;

export const home = {
  capsule: "Spin the capsule",
  headline: "Your prescription,",
  headlineFaded: "explained",
  // Large screens only.
  sentence: "Add a photo. Read it, hear it and ask about it in your own language.",
  takePhoto: "Take photo",
  upload: "Upload",
  drop: "or drop a photo or PDF here",
} as const;
