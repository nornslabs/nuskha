// What Button and IconButton share. Press shrinks in 0.18 s unless motion is reduced (R2.2).
export const BUTTON_BASE =
  "inline-flex cursor-pointer items-center justify-center rounded-full font-semibold " +
  "transition-[scale,background-color] duration-180 motion-safe:pressed:scale-97 " +
  "disabled:cursor-not-allowed disabled:border-transparent disabled:text-ink-secondary";

export const BUTTON_VARIANTS = {
  black: "bg-ink text-card hovered:bg-ink-secondary disabled:bg-dot-empty",
  white: "border border-hairline bg-card text-ink hovered:bg-dot-empty disabled:bg-dot-empty",
  text: "text-ink hovered:bg-dot-empty disabled:bg-transparent",
};

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;
