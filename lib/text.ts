// R1.3: every piece of screen text lives here. Labels are English for now.
export const TEXT = {
  appName: "Nuskha",
  appDescription: "Your prescription, said out loud in your language.",
  // S6: fixed wording from the product rules.
  safetyLine:
    "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
  health: {
    title: "Service health",
    checking: "Checking services",
    services: { sarvam: "Sarvam", database: "Database", storage: "File storage" },
    status: { ok: "Reachable", unreachable: "Not reachable" },
  },
} as const;
