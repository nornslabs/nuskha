import { CAPSULE_DOTS, CAPSULE_GRID, capsulePositions, pushFromFinger, SPIN_MS } from "./capsule";
import { cellCentres, FAINT_ALPHA, FAINT_RADIUS, fillDot, type Point } from "./dot";
import type { Frame, Painter } from "./dot-canvas";

/** What the person is doing to the capsule. The painter only reads it. */
export type CapsuleInput = {
  /** Where the finger is, in grid steps. */
  finger: () => Point | null;
  /** True once for each tap. */
  takeSpin: () => boolean;
};

function paintCapsule({ context, colour }: Frame, positions: Point[], pushes: Point[]) {
  context.fillStyle = colour("card");
  context.globalAlpha = FAINT_ALPHA;
  for (const cell of cellCentres(CAPSULE_GRID)) fillDot(context, cell, FAINT_RADIUS);
  context.globalAlpha = 1;
  CAPSULE_DOTS.forEach((dot, i) => {
    const push = pushes[i] ?? { x: 0, y: 0 };
    context.fillStyle = colour(dot.white ? "card" : "ink");
    fillDot(context, { x: positions[i].x + push.x, y: positions[i].y + push.y }, dot.radius);
  });
}

export function createCapsulePainter(input: CapsuleInput): Painter {
  let spinStart: number | null = null;
  let pushes: Point[] = [];

  return (frame) => {
    const { time, delta, still } = frame;
    if (input.takeSpin() && !still) spinStart ??= time;
    const spun = spinStart === null ? null : time - spinStart;
    const positions = capsulePositions(still ? Infinity : time, spun);
    // A finished spin ends where it began, so it can simply be forgotten.
    if (spun !== null && spun >= SPIN_MS) spinStart = null;
    pushes = still ? [] : pushFromFinger(positions, pushes, input.finger(), delta);
    paintCapsule(frame, positions, pushes);
  };
}
