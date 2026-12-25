/*
 * The wider layout of a screen with one picture and some words (R8.9). From 720
 * the two are centred together, the picture over the words. From 1100 they are
 * side by side, the words on the clean side of the haze and the picture on the
 * glow. Under 720 none of this applies.
 */
export const WIDE = {
  /** Holds both. A haze inside `picture` then covers all of this. */
  screen:
    "tablet:relative tablet:isolate tablet:justify-center tablet:py-16 " +
    "large:flex-row-reverse large:items-center large:gap-[clamp(2.5rem,8vw,7.5rem)] large:px-10",
  /** The side with the picture, which on a phone fills what the words leave. */
  picture: "tablet:static tablet:isolation-auto tablet:min-h-0 tablet:flex-none large:w-82",
  words: "tablet:mx-auto tablet:w-full tablet:max-w-110 large:mx-0 large:w-110 large:min-w-0",
  /** The app name or Back, which on a phone sits over the picture. */
  header: "tablet:absolute tablet:inset-x-0 tablet:top-0",
  headline: "tablet:text-[calc(42px*var(--text-scale))]",
} as const;
