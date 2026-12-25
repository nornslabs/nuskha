'use client'

export type AnswerMode = 'voice' | 'text';
export type AnswerModeToggleProps = { value: AnswerMode; onChange: (mode: AnswerMode) => void };

// TODO: Implement the answer-only voice/text switch.
export default function AnswerModeToggle(_props: AnswerModeToggleProps) {
  return null;
}
