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
  health: {
    title: "Service health",
    checking: "Checking services",
    services: { sarvam: "Sarvam", database: "Database", storage: "File storage" },
    status: { ok: "Reachable", unreachable: "Not reachable" },
  },
} as const;
