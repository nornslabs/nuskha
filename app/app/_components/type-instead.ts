// "Type instead" leaves Microphone off for a screen with a message box, which
// takes the cursor as it appears.
import { useEffect, useRef } from "react";

let wanted = false;

export const typeNext = () => {
  wanted = true;
};

/** Put the ref round a message box. */
export function useTypeHere() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!wanted) return;
    wanted = false;
    box.current?.querySelector("textarea")?.focus();
  }, []);

  return box;
}
