import type { ReactNode } from "react";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";

export type StepState = "done" | "now" | "waiting";

export type Step = { label: string; state: StepState };

// R2.7: the three differ in shape (tick, ringed dot, empty ring), not only colour.
const MARKERS: Record<StepState, ReactNode> = {
  done: (
    <>
      <circle cx="12" cy="12" r="12" className="fill-coral" />
      <path d="m7 12.5 3.5 3.5L17 9" className="fill-none stroke-card stroke-[2.5]" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  now: (
    <>
      <circle cx="12" cy="12" r="11" className="fill-card stroke-coral stroke-2" />
      <circle cx="12" cy="12" r="5" className="motion-safe:animate-beat origin-center fill-coral" />
    </>
  ),
  waiting: <circle cx="12" cy="12" r="11" className="fill-none stroke-ink-faded/50 stroke-2" />,
};

const LABELS: Record<StepState, string> = {
  done: "text-ink",
  now: "text-ink font-semibold",
  waiting: "text-ink-secondary",
};

const SEPARATOR = ", ";

/** Work in order, each step done, now or waiting. */
export function StepList({ steps }: { steps: readonly Step[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {steps.map(({ label, state }) => (
        <li key={label} aria-current={state === "now" ? "step" : undefined} className="text-body flex items-start gap-3">
          {/* As tall as one line of the label, so it stays beside the first line. */}
          <span className="flex h-[1.5em] items-center">
            <svg data-marker={state} aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0">
              {MARKERS[state]}
            </svg>
          </span>
          <span data-label className={classNames("min-w-0 wrap-anywhere", LABELS[state])}>
            {label}
            <span className="sr-only">
              {SEPARATOR}
              {TEXT.reading.stepStates[state]}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
