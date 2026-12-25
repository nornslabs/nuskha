import { describe, expect, test } from "vitest";
import { CAPSULE_DOTS, CAPSULE_GRID, capsulePositions, pushFromFinger } from "@/lib/design/dots/capsule";
import { createCapsulePainter } from "@/lib/design/dots/capsule-painter";
import { cellCentres, clamp01, type Point } from "@/lib/design/dots/dot";
import type { Frame, Painter } from "@/lib/design/dots/dot-canvas";
import { paintVoiceWave, WAVE_GRID } from "@/lib/design/dots/voice-wave";

// Times and behaviour come from the design spec: gather in 1.2 s, float and
// tilt, move away from a finger, spin on a tap, still with reduced motion.

/** A canvas that only records the dots filled on it. */
function recorder() {
  const dots: { x: number; y: number; radius: number; alpha: number; colour: string }[] = [];
  const context = {
    fillStyle: "",
    globalAlpha: 1,
    beginPath() {},
    arc(x: number, y: number, radius: number) {
      dots.push({ x, y, radius, alpha: this.globalAlpha, colour: this.fillStyle });
    },
    fill() {},
  };
  return { dots, context: context as unknown as CanvasRenderingContext2D };
}

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = ({ x, y }: Point, { columns, rows }: { columns: number; rows: number }) =>
  x >= 0 && x <= columns && y >= 0 && y <= rows;

describe("grid", () => {
  test("gives the centre of every cell, row by row", () => {
    expect(cellCentres({ columns: 2, rows: 2 })).toEqual([
      { x: 0.5, y: 0.5 }, { x: 1.5, y: 0.5 }, { x: 0.5, y: 1.5 }, { x: 1.5, y: 1.5 },
    ]);
  });

  test.each([[-1, 0], [0.4, 0.4], [3, 1]])("keeps %s between 0 and 1", (value, clamped) => {
    expect(clamp01(value)).toBe(clamped);
  });
});

describe("capsule", () => {
  const finished = capsulePositions(Infinity, null);

  test("has a black half and a white half inside its grid", () => {
    expect(CAPSULE_DOTS.some((dot) => dot.white)).toBe(true);
    expect(CAPSULE_DOTS.some((dot) => !dot.white)).toBe(true);
    expect(finished).toHaveLength(CAPSULE_DOTS.length);
    for (const position of finished) expect(inside(position, CAPSULE_GRID)).toBe(true);
  });

  test("gathers from scattered places into its shape in 1.2 s", () => {
    expect(capsulePositions(0, null)).toEqual(CAPSULE_DOTS.map((dot) => dot.scattered));
    capsulePositions(1200, null).forEach((position, i) => expect(far(position, finished[i])).toBeLessThan(0.01));
  });

  test("floats after gathering, and a spin turns it and returns", () => {
    const at = 1200 + 1000;
    expect(far(capsulePositions(at, null)[0], finished[0])).toBeGreaterThan(0.1);
    expect(far(capsulePositions(at, 450)[0], capsulePositions(at, null)[0])).toBeGreaterThan(3);
    capsulePositions(at, 900).forEach((position, i) =>
      expect(far(position, capsulePositions(at, null)[i])).toBeLessThan(0.01),
    );
  });

  test("moves dots away from a finger and lets them come back", () => {
    const dots = [{ x: 5, y: 5 }, { x: 15, y: 5 }];
    const pushed = pushFromFinger(dots, [], { x: 4, y: 5 }, 1000);
    expect(pushed[0].x).toBeGreaterThan(1);
    expect(pushed[1]).toEqual({ x: 0, y: 0 });
    expect(pushFromFinger(dots, pushed, null, 1000)[0].x).toBeCloseTo(0, 3);
    // A finger exactly on a dot must not produce NaN.
    expect(pushFromFinger(dots, [], dots[0], 16)[0]).toEqual({ x: 0, y: 0 });
  });
});

describe("capsule painter", () => {
  /** Paints one frame and returns where the capsule's own dots went. */
  function paint(painter: Painter, frame: Partial<Frame>) {
    const { dots, context } = recorder();
    painter({ context, time: 2000, delta: 16, still: false, colour: (name) => name, ...frame });
    return dots.filter((dot) => dot.alpha === 1);
  }
  const painter = (finger: Point | null = null, taps = 0) =>
    createCapsulePainter({ finger: () => finger, takeSpin: () => taps-- > 0 });

  test("draws the white and black halves", () => {
    const colours = paint(painter(), {}).map((dot) => dot.colour);
    expect(new Set(colours)).toEqual(new Set(["card", "ink"]));
    expect(colours).toHaveLength(CAPSULE_DOTS.length);
  });

  test("spins after a tap", () => {
    const tapped = painter(null, 1);
    paint(tapped, { time: 2000 });
    const spinning = paint(tapped, { time: 2450 });
    expect(far(spinning[0], paint(painter(), { time: 2450 })[0])).toBeGreaterThan(3);
  });

  test("parts the dots around a finger", () => {
    const [first] = paint(painter(), { delta: 1000 });
    const [pushed] = paint(painter({ x: first.x + 0.5, y: first.y }), { delta: 1000 });
    expect(pushed.x).toBeLessThan(first.x - 1);
  });

  test("ignores taps and fingers with reduced motion", () => {
    const finished = paint(painter(), { still: true });
    const touched = painter(finished[0], 1);
    paint(touched, { still: true });
    expect(paint(touched, { still: true, time: 2450 })).toEqual(finished);
  });
});

describe("voice wave", () => {
  function paint(time: number) {
    const { dots, context } = recorder();
    paintVoiceWave(context, time, "white");
    return dots;
  }

  test("draws a dot in every cell, inside its grid", () => {
    const dots = paint(0);
    expect(dots).toHaveLength(WAVE_GRID.columns * WAVE_GRID.rows);
    for (const dot of dots) expect(inside(dot, WAVE_GRID)).toBe(true);
  });

  test("moves with time", () => {
    expect(paint(300)).not.toEqual(paint(0));
  });
});
