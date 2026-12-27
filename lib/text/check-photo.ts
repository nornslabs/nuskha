export const checkPhoto = {
  title: "Check the photo",
  question: "Can you read every word?",
  checks: ["The whole page is in view", "The words are sharp", "There is enough light"],
  use: "Use this photo",
  useMultiple: (count: number) => `Use these ${count} photos`,
  again: "Take again",
  photo: "Your prescription photo",
  pdf: "PDF file",
  // R8.8
  webcam: {
    title: "Take a photo of the page",
    view: "What the camera sees",
    shoot: "Take the photo",
    failed: "The camera did not start. Close this and try again, or upload a photo.",
  },
  // R3.8
  cameraOff: {
    headline: "The camera is off",
    sentence: "Upload a photo you already have, or allow the camera in your browser settings.",
    primary: "Upload a photo",
    secondary: "Try the camera again",
  },
} as const;
