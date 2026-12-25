import type { ReactNode } from "react";
import { Haze, type HazeSize } from "@/components/design/Haze";
import { Section } from "../_components/Section";

const SEPARATOR = ", ";
const SAMPLE = {
  appName: "Nuskha",
  headline: "Your prescription, ",
  faded: "explained",
  settings: "Settings",
  answers: "Answers",
  listening: "Listening",
  language: "English",
  question: "Can I take two tablets?",
};

// Each haze on a phone-shaped screen, with text where the designs put it.
const EXAMPLES: { size: HazeSize; use: string; text: ReactNode }[] = [
  {
    size: "top",
    use: "home and status screens",
    text: (
      <>
        <p className="text-medicine">{SAMPLE.appName}</p>
        <p className="text-home mt-auto mb-[35%]">
          {SAMPLE.headline}
          <span className="text-ink-faded">{SAMPLE.faded}</span>
        </p>
      </>
    ),
  },
  {
    size: "strip",
    use: "chat and settings",
    text: (
      <>
        <p className="text-medicine">{SAMPLE.settings}</p>
        <p className="text-label mt-24 text-ink-secondary">{SAMPLE.answers}</p>
      </>
    ),
  },
  {
    size: "most",
    use: "voice",
    text: (
      <>
        <p className="text-screen">
          {SAMPLE.listening}
          <br />
          {SAMPLE.language}
        </p>
        <p className="text-body mt-auto">{SAMPLE.question}</p>
      </>
    ),
  },
];

export default function HazeSizes() {
  return (
    <Section title="Haze">
      {EXAMPLES.map(({ size, use, text }) => (
        <div key={size} className="flex min-w-0 flex-col gap-1">
          <span className="text-safety text-ink-secondary">{[size, use].join(SEPARATOR)}</span>
          <div
            data-testid={`haze-${size}`}
            className="relative isolate flex aspect-[390/844] flex-col overflow-hidden rounded-3xl border border-hairline bg-page p-5"
          >
            <Haze size={size} />
            {text}
          </div>
        </div>
      ))}
    </Section>
  );
}
