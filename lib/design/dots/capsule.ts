import { cellCentres, clamp01, type Grid, type Point } from "./dot";

// The capsule of the live design. Its lengths are design pixels; one grid step is STEP of them.
export const CAPSULE_GRID: Grid = { columns: 19, rows: 18 };
const STEP = 18;
const CENTRE: Point = { x: 176, y: 160 };
const HALF_LENGTH = 109; // centre to the centre of each rounded end
const RADIUS = 74;
const EDGE_FADE = 16;
const AXIS_ANGLE = -0.785; // towards the white end, up and right
const SWAY = { radians: 0.2, speed: 0.8 };
const BOB = { height: 7, speed: 1.1 };
const SHIMMER = { size: 0.9, speed: 2.4, wavelength: 0.045 };
const FINGER = { reach: 80, push: 9, grow: 2.6 };
const SPRING = { pull: 9, friction: 0.12, tap: 11 };

/** The finished, still capsule that reduced motion shows: this many seconds in. */
export const STILL_SECONDS = 3;

/** How far a tap has turned the capsule, and how fast it is still turning. */
export type Spin = { angle: number; speed: number };

/** A tap. */
export const flick = ({ angle, speed }: Spin): Spin => ({ angle, speed: speed + SPRING.tap });

/** The spring that brings a spun capsule to rest on a whole turn. */
export function stepSpin({ angle, speed }: Spin, seconds: number): Spin {
  const home = Math.round(angle / (2 * Math.PI)) * 2 * Math.PI;
  const next = (speed + (home - angle) * SPRING.pull * seconds) * SPRING.friction ** seconds;
  return { angle: angle + next * seconds, speed: next };
}

export type CapsuleDot = { at: Point; radius: number; alpha: number; white: boolean };

type Pose = { seconds: number; turn: number; finger: Point | null };

const smooth = (t: number) => t * t * (3 - 2 * t);

/** One dot of the grid: nearby dots move away from the finger and grow. */
function dotAt(cell: Point, { seconds, turn, finger }: Pose): CapsuleDot {
  let x = cell.x * STEP;
  let y = cell.y * STEP;
  const angle = AXIS_ANGLE + SWAY.radians * Math.sin(seconds * SWAY.speed) + turn;
  const centreY = CENTRE.y + BOB.height * Math.sin(seconds * BOB.speed);
  const dx = x - CENTRE.x;
  const dy = y - centreY;
  const along = dx * Math.cos(angle) + dy * Math.sin(angle);
  const across = -dx * Math.sin(angle) + dy * Math.cos(angle);
  const away = Math.hypot(along - Math.max(-HALF_LENGTH, Math.min(HALF_LENGTH, along)), across);
  const inside = smooth(clamp01((RADIUS - away) / EDGE_FADE));
  // Dots appear from the middle outwards.
  const born = clamp01(seconds * 1.5 - Math.hypot(dx, dy) / 210);
  const shimmer = SHIMMER.size * Math.sin(seconds * SHIMMER.speed - along * SHIMMER.wavelength);
  let radius = 2 + (5.2 + shimmer) * inside;
  if (finger) {
    const fx = x - finger.x * STEP;
    const fy = y - finger.y * STEP;
    const distance = Math.hypot(fx, fy);
    const near = Math.max(0, 1 - distance / FINGER.reach);
    if (distance > 1) {
      x += (fx / distance) * near * FINGER.push;
      y += (fy / distance) * near * FINGER.push;
    }
    radius += near * FINGER.grow * (0.3 + inside);
  }
  const white = along > 0;
  const alpha = born * (inside > 0.02 ? 0.35 + 0.65 * inside : white ? 0.5 : 0.2);
  return { at: { x: x / STEP, y: y / STEP }, radius: (radius * (0.4 + 0.6 * born)) / STEP, alpha, white };
}

/** Every dot `seconds` after the capsule appeared. `finger` is in grid steps. */
export function capsuleDots(seconds: number, turn = 0, finger: Point | null = null): CapsuleDot[] {
  return cellCentres(CAPSULE_GRID).map((cell) => dotAt(cell, { seconds, turn, finger }));
}
