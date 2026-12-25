"use client";

import { useCallback, useRef, type PointerEvent } from "react";
import { classNames } from "@/lib/design/class-names";
import { CAPSULE_DOTS, CAPSULE_GRID, capsulePositions, pushFromFinger, SPIN_MS } from "@/lib/design/dots/capsule";
import { cellCentres, FAINT_ALPHA, FAINT_RADIUS, fillDot, type Point } from "@/lib/design/dots/dot";
import { useDotCanvas, type Painter } from "@/lib/design/dots/use-dot-canvas";

export type DottedCapsuleProps = {
  /** What a tap does, read out by screen readers. */
  label: string;
  className?: string;
};

/**
 * The dotted capsule. Its dots gather, then it floats and tilts; they move away
 * from a finger, and a tap or Enter spins it. Give it a width; it keeps its shape.
 * The white half and dots need the haze or another coral background behind them.
 */
export function DottedCapsule({ label, className }: DottedCapsuleProps) {
  const finger = useRef<Point | null>(null);
  const spinAsked = useRef(false);

  const createPainter = useCallback((): Painter => {
    let spinStart: number | null = null;
    let pushes: Point[] = [];

    return ({ context, time, delta, still, colour }) => {
      if (spinAsked.current) {
        spinAsked.current = false;
        if (!still && spinStart === null) spinStart = time;
      }
      const spun = spinStart === null ? null : time - spinStart;
      const positions = capsulePositions(still ? Infinity : time, spun);
      // A finished spin ends where it began, so it can simply be forgotten.
      if (spun !== null && spun >= SPIN_MS) spinStart = null;
      pushes = still ? [] : pushFromFinger(positions, pushes, finger.current, delta);

      context.fillStyle = colour("card");
      context.globalAlpha = FAINT_ALPHA;
      for (const cell of cellCentres(CAPSULE_GRID)) fillDot(context, cell, FAINT_RADIUS);
      context.globalAlpha = 1;
      CAPSULE_DOTS.forEach((dot, i) => {
        const push = pushes[i] ?? { x: 0, y: 0 };
        context.fillStyle = colour(dot.white ? "card" : "ink");
        fillDot(context, { x: positions[i].x + push.x, y: positions[i].y + push.y }, dot.radius);
      });
    };
  }, []);

  const canvas = useDotCanvas(CAPSULE_GRID, createPainter);

  function follow(event: PointerEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    finger.current = {
      x: ((event.clientX - box.left) / box.width) * CAPSULE_GRID.columns,
      y: ((event.clientY - box.top) / box.height) * CAPSULE_GRID.rows,
    };
  }
  function lift() {
    finger.current = null;
  }

  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => (spinAsked.current = true)}
      onPointerDown={follow}
      onPointerMove={follow}
      onPointerLeave={lift}
      onPointerCancel={lift}
      // pan-y: the page still scrolls, and a sideways finger moves the dots.
      className={classNames("block w-full cursor-pointer touch-pan-y select-none rounded-3xl", className)}
    >
      <canvas ref={canvas} aria-hidden="true" className="block aspect-19/18 w-full" />
    </button>
  );
}
