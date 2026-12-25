import { useEffect, useState } from "react";

/** Whole seconds since `running` last became true. They stay once it stops. */
export function useSeconds(running: boolean): number {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!running) return;
    const began = Date.now();
    const update = () => setSeconds(Math.floor((Date.now() - began) / 1000));
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [running]);

  return seconds;
}
