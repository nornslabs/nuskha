import { cellCentres, clamp01, FAINT_ALPHA, FAINT_RADIUS, fillDot, type Grid } from "./dot";

// The wave of the Listening screen (docs/design/phone/08-voice.jpg).
export const WAVE_GRID: Grid = { columns: 17, rows: 19 };
const MIDDLE_ROW = 9.5;
// How many rows each column reaches above and below the middle.
const HEIGHTS = [0, 0.6, 0.7, 0.8, 1.6, 1.7, 1.2, 2, 2.2, 2.4, 3, 2.3, 1.6, 1.7, 1.4, 0.3, 0];
const MAX_DOT = 0.38;
const SWING = 0.4;
const PERIOD_MS = 1100;
const COLUMN_SHIFT = 1.7;

/** Draws the wave `time` ms after it started; 0 is the still, finished picture. */
export function paintVoiceWave(context: CanvasRenderingContext2D, time: number, colour: string) {
  context.fillStyle = colour;
  for (const cell of cellCentres(WAVE_GRID)) {
    const column = Math.floor(cell.x);
    const shift = column * COLUMN_SHIFT;
    const swing = Math.sin((time / PERIOD_MS) * Math.PI * 2 + shift) - Math.sin(shift);
    const height = Math.max(0, HEIGHTS[column] * (1 + SWING * swing));
    const fill = clamp01(height - Math.abs(cell.y - MIDDLE_ROW) + 1);
    context.globalAlpha = fill > 0 ? 1 : FAINT_ALPHA;
    fillDot(context, cell, FAINT_RADIUS + (MAX_DOT - FAINT_RADIUS) * fill);
  }
}
