"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "../motion";
import type { Grid } from "./dot";

const MAX_FRAME_MS = 100;

export type Frame = {
  context: CanvasRenderingContext2D; // scaled so that 1 is one grid step
  time: number; // ms of motion so far; only counts while the drawing is seen
  delta: number; // ms since the last frame
  still: boolean; // reduced motion: draw the finished state (R2.2)
  colour: (name: "ink" | "card") => string;
};

export type Painter = (frame: Frame) => void;

/**
 * Runs a dotted drawing on a canvas. `createPainter` holds the drawing's own
 * state and must be stable. Drawing stops while the page or canvas is hidden (R2.4).
 */
export function useDotCanvas({ columns, rows }: Grid, createPainter: () => Painter) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const paint = createPainter();
    const styles = getComputedStyle(canvas);
    const colour: Frame["colour"] = (name) => styles.getPropertyValue(`--color-${name}`);
    let time = 0;
    let previous: number | null = null;
    let request: number | null = null;
    let onScreen = false;

    const draw = (delta: number) => {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.setTransform(canvas.width / columns, 0, 0, canvas.height / rows, 0, 0);
      paint({ context, time, delta, still, colour });
    };
    const tick = (now: number) => {
      const delta = previous === null ? 0 : Math.min(now - previous, MAX_FRAME_MS);
      previous = now;
      time += delta;
      draw(delta);
      request = requestAnimationFrame(tick);
    };
    const stop = () => {
      if (request !== null) cancelAnimationFrame(request);
      request = null;
      previous = null;
    };
    const startOrStop = () => {
      if (!onScreen || document.visibilityState === "hidden") stop();
      else if (still) draw(0);
      else request ??= requestAnimationFrame(tick);
    };

    const resize = new ResizeObserver(() => {
      canvas.width = Math.round(canvas.clientWidth * window.devicePixelRatio);
      canvas.height = Math.round(canvas.clientHeight * window.devicePixelRatio);
      draw(0); // resizing wipes the canvas
    });
    const seen = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      startOrStop();
    });
    resize.observe(canvas);
    seen.observe(canvas);
    document.addEventListener("visibilitychange", startOrStop);

    return () => {
      stop();
      resize.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", startOrStop);
    };
  }, [columns, rows, createPainter, still]);

  return ref;
}
