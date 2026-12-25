export const errors = {
  tooManyRequests: "You have made too many requests. Please wait a little and try again.",
  // The error screens (R3.7). Each headline and sentence is also recorded: see lib/error-speech.ts.
  screens: {
    "upload-failed": {
      headline: "Your photo was not sent",
      sentence: "Check your internet connection, then try again.",
    },
    "slow-reading": {
      headline: "Reading is taking too long",
      sentence: "Please wait a little, then try again.",
    },
    "went-wrong": {
      headline: "Something went wrong",
      sentence: "Please try again, or take a new photo.",
    },
  },
  listen: "Listen",
  stopListening: "Stop",
  tryAgain: "Try again",
  anotherPhoto: "Take another photo",
} as const;
