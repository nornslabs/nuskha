const KEY = "nuskha.speech.pace";

/** The speaking speed chosen in Settings, 1 when none is saved. */
export function savedPace(): number {
  try {
    const pace = Number(window.localStorage.getItem(KEY));
    return pace >= 0.5 && pace <= 2 ? pace : 1;
  } catch {
    return 1;
  }
}
