// What Button and IconButton share. As in the live design, only a press moves them:
// hover changes nothing. Press shrinks in 0.18 s unless motion is reduced (R2.2).
export const BUTTON_BASE =
  "inline-flex cursor-pointer items-center justify-center rounded-full font-semibold " +
  "transition-[scale] duration-180 ease-spring motion-safe:pressed:scale-93 " +
  "disabled:cursor-not-allowed disabled:border-transparent disabled:text-ink-secondary";

export const BUTTON_VARIANTS = {
  black: "bg-ink text-card disabled:bg-dot-empty",
  white: "border border-hairline bg-card text-ink disabled:bg-dot-empty",
  text: "text-ink disabled:bg-transparent",
  /** Pale coral, for deleting. */
  tint: "bg-tint text-warning disabled:bg-dot-empty",
};

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;
