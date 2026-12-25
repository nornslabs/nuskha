export const conversation = {
  // Read out before a message, so the speaker is not shown by place and colour alone.
  you: "You",
  speaker: (name: string) => `${name}: `,
  play: "Play",
  stop: "Stop",
  add: "Add",
  speak: "Speak",
  send: "Send",
  placeholder: "Ask about your prescription",
} as const;

// Questions and answers.
export const chat = {} as const;
