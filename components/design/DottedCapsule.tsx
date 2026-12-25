"use client";

import { useCallback, useRef, type PointerEvent } from "react";
import { classNames } from "@/lib/design/class-names";
import { CAPSULE_GRID } from "@/lib/design/dots/capsule";
import { createCapsulePainter } from "@/lib/design/dots/capsule-painter";
import type { Point } from "@/lib/design/dots/dot";
import { useDotCanvas } from "@/lib/design/dots/use-dot-canvas";

export type DottedCapsuleProps = {
  /** What a tap does, read out by screen readers. */
  label: string;
  className?: string;
};

/** Follows the finger and the taps, and draws the capsule's answer to them. */
function useCapsule() {
  const finger = useRef<Point | null>(null);
  const spinAsked = useRef(false);

  const createPainter = useCallback(
    () =>
      createCapsulePainter({
        finger: () => finger.current,
        takeSpin: () => {
          const asked = spinAsked.current;
          spinAsked.current = false;
          return asked;
        },
      }),
    [],
  );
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
  function spin() {
    spinAsked.current = true;
  }

  return { canvas, follow, lift, spin };
}

/**
 * The dotted capsule. Its dots gather, then it floats and tilts; they move away
 * from a finger, and a tap or Enter spins it. Give it a width; it keeps its shape.
 * The white half and dots need the haze or another coral background behind them.
 */
export function DottedCapsule({ label, className }: DottedCapsuleProps) {
  const { canvas, follow, lift, spin } = useCapsule();

  return (
    <button
      type="button"
      aria-label={label}
      onClick={spin}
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
