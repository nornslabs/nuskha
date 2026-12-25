export const checkPhoto = {
  title: "Check the photo",
  question: "Can you read every word?",
  checks: ["The whole page is in view", "The words are sharp", "There is enough light"],
  use: "Use this photo",
  again: "Take again",
  photo: "Your prescription photo",
  pdf: "PDF file",
  // R3.8
  cameraOff: {
    headline: "The camera is off",
    sentence: "Upload a photo you already have, or allow the camera in your browser settings.",
    primary: "Upload a photo",
    secondary: "Try the camera again",
  },
} as const;
