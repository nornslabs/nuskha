"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "../motion";
import type { Grid } from "./dot";
import { runDotCanvas, type Painter } from "./dot-canvas";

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

    return runDotCanvas({ canvas, context, grid: { columns, rows }, paint: createPainter(), still });
  }, [columns, rows, createPainter, still]);

  return ref;
}
