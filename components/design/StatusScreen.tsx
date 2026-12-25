import type { ReactNode } from "react";
import { Button, type ButtonProps } from "./Button";
import { Haze } from "./Haze";

export type StatusScreenProps = {
  /** What the screen is about: a StatusIcon, or a drawing such as a receipt. */
  picture: ReactNode;
  headline: string;
  sentence: string;
  /** The black button. */
  primary: Omit<ButtonProps, "variant">;
  /** The text-only button. */
  secondary: Omit<ButtonProps, "variant">;
  /** Above the picture, over the haze: the app name or a back button. */
  header?: ReactNode;
  /** h1 on a screen of its own. */
  headingLevel?: "h1" | "h2" | "h3";
};

/**
 * A whole screen with one thing to say. It fills its parent, which must be a
 * flex column with a height, such as `flex min-h-dvh flex-col`.
 */
export function StatusScreen(props: StatusScreenProps) {
  const { picture, headline, sentence, primary, secondary, header, headingLevel: Heading = "h1" } = props;

  return (
    <div className="relative isolate flex flex-1 flex-col">
      <div className="relative flex min-h-64 flex-1 flex-col">
        {/*
         * The haze is 62% of its parent's height, so a parent this tall ends it
         * where the words begin, at any text size (R2.5).
         */}
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[161%]">
          <Haze size="top" />
        </div>
        {header && <div className="p-5">{header}</div>}
        <div data-status-picture className="flex flex-1 items-center justify-center p-5">
          {picture}
        </div>
      </div>
      <div className="flex flex-col gap-3 p-5 wrap-break-word">
        <Heading className="text-screen text-balance">{headline}</Heading>
        <p className="text-body text-ink-secondary">{sentence}</p>
        <Button {...primary} variant="black" />
        <Button {...secondary} variant="text" />
      </div>
    </div>
  );
}

/** A large icon in a pale circle. Pass its 24-unit path as `d`. */
export function StatusIcon({ d }: { d: string }) {
  return (
    <span className="flex size-36 items-center justify-center rounded-full bg-card/90">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-14 fill-none stroke-ink stroke-[1.7]">
        <path d={d} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
