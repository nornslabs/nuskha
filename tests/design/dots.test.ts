import { describe, expect, test } from "vitest";
import { CAPSULE_GRID, capsuleDots, flick, stepSpin, type Spin } from "@/lib/design/dots/capsule";
import { createCapsulePainter } from "@/lib/design/dots/capsule-painter";
import { cellCentres, clamp01, type Point } from "@/lib/design/dots/dot";
import type { Frame, Painter } from "@/lib/design/dots/dot-canvas";
import { paintVoiceWave, WAVE_GRID } from "@/lib/design/dots/voice-wave";

// Behaviour comes from the live design: dots appear from the middle, the capsule
// sways, dots near a pointer move away and grow, a tap spins it.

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
  const finished = capsuleDots(3);
  const inCapsule = finished.filter((dot) => dot.alpha === 1);

  test("fills the grid, with a black half and a white half", () => {
    expect(finished).toHaveLength(CAPSULE_GRID.columns * CAPSULE_GRID.rows);
    for (const dot of finished) expect(inside(dot.at, CAPSULE_GRID)).toBe(true);
    expect(new Set(inCapsule.map((dot) => dot.white))).toEqual(new Set([true, false]));
  });

  test("appears from the middle outwards, all shown within a second and a half", () => {
    expect(capsuleDots(0).every((dot) => dot.alpha === 0)).toBe(true);
    const early = capsuleDots(0.4).filter((dot) => dot.alpha > 0);
    expect(early.length).toBeGreaterThan(0);
    expect(early.length).toBeLessThan(finished.length);
    expect(capsuleDots(1.5).every((dot) => dot.alpha > 0)).toBe(true);
  });

  test("sways and bobs once shown", () => {
    expect(capsuleDots(5)).not.toEqual(finished);
  });

  test("moves dots near a pointer away and makes them bigger", () => {
    const dot = inCapsule[0];
    const pointer = { x: dot.at.x + 0.5, y: dot.at.y };
    const pushed = capsuleDots(3, 0, pointer)[finished.indexOf(dot)];
    expect(pushed.at.x).toBeLessThan(dot.at.x);
    expect(pushed.radius).toBeGreaterThan(dot.radius);
  });

  test("copes with a pointer exactly on a dot", () => {
    const [first] = capsuleDots(3, 0, finished[0].at);
    expect(Number.isFinite(first.at.x)).toBe(true);
  });

  test("swings round after a tap and springs back to rest", () => {
    let spin: Spin = flick({ angle: 0, speed: 0 });
    let furthest = 0;
    for (let frame = 0; frame < 600; frame += 1) {
      spin = stepSpin(spin, 1 / 60);
      furthest = Math.max(furthest, spin.angle);
    }
    expect(furthest).toBeGreaterThan(2);
    expect(Math.abs(spin.angle - Math.round(spin.angle / (2 * Math.PI)) * 2 * Math.PI)).toBeLessThan(0.05);
  });
});

describe("capsule painter", () => {
  /** Paints one frame and returns where every dot went. */
  function paint(painter: Painter, frame: Partial<Frame>) {
    const { dots, context } = recorder();
    painter({ context, time: 3000, delta: 16, still: false, colour: (name) => name, ...frame });
    return dots;
  }
  const painter = (finger: Point | null = null, taps = 0) =>
    createCapsulePainter({ finger: () => finger, takeSpin: () => taps-- > 0 });

  test("draws the white and black halves", () => {
    expect(new Set(paint(painter(), {}).map((dot) => dot.colour))).toEqual(new Set(["card", "ink"]));
  });

  test("turns after a tap", () => {
    expect(paint(painter(null, 1), { delta: 100 })).not.toEqual(paint(painter(), { delta: 100 }));
  });

  test("ignores taps and fingers with reduced motion", () => {
    const finished = paint(painter(), { still: true });
    const touched = painter({ x: 9, y: 9 }, 1);
    paint(touched, { still: true });
    expect(paint(touched, { still: true, time: 9000 })).toEqual(finished);
  });
});

describe("voice wave", () => {
  function paint(time: number, level?: number) {
    const { dots, context } = recorder();
    paintVoiceWave(context, time, "white", level);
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

  test("rises with the voice it follows", () => {
    const size = (level: number) => paint(1000, level).reduce((sum, dot) => sum + dot.radius, 0);
    expect(size(1)).toBeGreaterThan(size(0) * 1.5);
  });
});
