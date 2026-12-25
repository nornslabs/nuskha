import { cellCentres, clamp01, type Grid, type Point } from "./dot";

// The capsule of the home screen (docs/design/phone/02-home.jpg).
export const CAPSULE_GRID: Grid = { columns: 19, rows: 18 };
const CENTRE: Point = { x: 9.5, y: 9 };
const HALF_LENGTH = 5.6; // centre to the centre of each rounded end
const RADIUS = 4;
const AXIS: Point = { x: Math.SQRT1_2, y: -Math.SQRT1_2 }; // towards the white end, up and right

const MIN_DOT = 0.14;
const MAX_DOT = 0.42;
const EDGE_FADE = 1.4; // how far in from the edge the dots reach full size

const GATHER_MS = 1200;
const BOB = { height: 0.35, periodMs: 4000 };
const TILT = { radians: (4 * Math.PI) / 180, periodMs: 5600 };
export const SPIN_MS = 900;
const SPIN_SHRINK = 0.18; // so the ends stay inside the grid when upright

const FINGER_REACH = 3.2;
const FINGER_EASE_MS = 80;

export type CapsuleDot = {
  rest: Point; // from the centre
  scattered: Point; // where it gathers from, on the grid
  radius: number;
  white: boolean;
};

/** A fixed "random" number from 0 to 1, so every load looks the same. */
function noise(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

export const CAPSULE_DOTS: readonly CapsuleDot[] = cellCentres(CAPSULE_GRID).flatMap((cell, i) => {
  const rest = { x: cell.x - CENTRE.x, y: cell.y - CENTRE.y };
  const along = rest.x * AXIS.x + rest.y * AXIS.y;
  const onAxis = Math.min(HALF_LENGTH, Math.max(-HALF_LENGTH, along));
  const inside = RADIUS - Math.hypot(rest.x - onAxis * AXIS.x, rest.y - onAxis * AXIS.y);
  if (inside <= 0) return [];
  return [
    {
      rest,
      scattered: { x: noise(i + 1) * CAPSULE_GRID.columns, y: noise(i + 1000) * CAPSULE_GRID.rows },
      radius: MIN_DOT + (MAX_DOT - MIN_DOT) * clamp01(inside / EDGE_FADE),
      white: along >= 0,
    },
  ];
});

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const wave = (ms: number, periodMs: number) => Math.sin((ms / periodMs) * Math.PI * 2);

/**
 * Where each dot is `time` ms after gathering began. `spun` is how long ago a
 * spin started, or null. Pass an infinite `time` for the finished, still capsule.
 */
export function capsulePositions(time: number, spun: number | null): Point[] {
  const gathered = clamp01(time / GATHER_MS);
  const floating = Number.isFinite(time) ? Math.max(0, time - GATHER_MS) : 0;
  const spin = spun === null ? 0 : clamp01(spun / SPIN_MS);
  const angle = TILT.radians * wave(floating, TILT.periodMs) + Math.PI * 2 * easeInOut(spin);
  const scale = 1 - SPIN_SHRINK * Math.sin(Math.PI * spin);
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const bob = BOB.height * wave(floating, BOB.periodMs);
  const pull = easeOut(gathered);

  return CAPSULE_DOTS.map(({ rest, scattered }) => {
    const x = CENTRE.x + rest.x * cos - rest.y * sin;
    const y = CENTRE.y + rest.x * sin + rest.y * cos + bob;
    return { x: scattered.x + (x - scattered.x) * pull, y: scattered.y + (y - scattered.y) * pull };
  });
}

/** Eases each dot's push away from the finger (or back, when there is none). */
export function pushFromFinger(positions: Point[], pushes: Point[], finger: Point | null, deltaMs: number): Point[] {
  const ease = 1 - Math.exp(-deltaMs / FINGER_EASE_MS);
  return positions.map((dot, i) => {
    const push = pushes[i] ?? { x: 0, y: 0 };
    let target = { x: 0, y: 0 };
    if (finger) {
      const away = { x: dot.x - finger.x, y: dot.y - finger.y };
      const distance = Math.hypot(away.x, away.y);
      if (distance < FINGER_REACH) {
        const by = (FINGER_REACH - distance) / (distance || 1);
        target = { x: away.x * by, y: away.y * by };
      }
    }
    return { x: push.x + (target.x - push.x) * ease, y: push.y + (target.y - push.y) * ease };
  });
}
