import { capsuleDots, flick, STILL_SECONDS, stepSpin, type Spin } from "./capsule";
import { fillDot, type Point } from "./dot";
import type { Painter } from "./dot-canvas";

/** What the person is doing to the capsule. The painter only reads it. */
export type CapsuleInput = {
  /** Where the finger or pointer is, in grid steps. */
  finger: () => Point | null;
  /** True once for each tap. */
  takeSpin: () => boolean;
};

export function createCapsulePainter(input: CapsuleInput): Painter {
  let spin: Spin = { angle: 0, speed: 0 };

  return ({ context, colour, time, delta, still }) => {
    if (input.takeSpin() && !still) spin = flick(spin);
    spin = stepSpin(spin, delta / 1000);
    const dots = still ? capsuleDots(STILL_SECONDS) : capsuleDots(time / 1000, spin.angle, input.finger());
    for (const { at, radius, alpha, white } of dots) {
      context.globalAlpha = alpha;
      context.fillStyle = colour(white ? "card" : "ink");
      fillDot(context, at, radius);
    }
    context.globalAlpha = 1;
  };
}
