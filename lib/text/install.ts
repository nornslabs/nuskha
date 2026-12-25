export const install = {
  headline: "Keep Nuskha on your phone",
  sentence: "It opens in one tap, fills the whole screen, and your saved prescriptions play without internet.",
  primary: "Add to home screen",
  secondary: "Not now",
  /** On Home's card, which leads to the screen. */
  open: "Install",
  devices: { tablet: "tablet", computer: "computer" },
  wide: (device: string) => ({
    headline: `Keep Nuskha on this ${device}`,
    sentence: "It opens in its own window, and your saved prescriptions play without internet.",
    primary: "Install",
  }),
  iosSteps: ["Tap the Share button in your browser.", "Choose “Add to Home Screen”."],
  howTo: "Open your browser menu, then choose “Add to Home screen”.",
} as const;
