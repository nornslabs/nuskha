import { cellCentres, clamp01, fillDot, type Grid } from "./dot";

// The wave of the live design's Listening screen. One grid step is STEP design pixels.
export const WAVE_GRID: Grid = { columns: 17, rows: 19 };
const STEP = 20.5;
const MIDDLE_ROW = 9.5;
// How many rows each column reaches above and below the middle.
const HEIGHTS = [1, 2, 4, 3.5, 6, 8, 6, 7.5, 9, 7, 6, 7.5, 5.5, 4, 4, 2, 1];
const STILL_SECONDS = 3;
// How much of the wave is left in silence, when it follows a voice.
const QUIET = 0.15;

/**
 * Draws the wave `time` ms after it started; 0 is the still, finished picture.
 * With a `level` (0 to 1) it rises and falls with that voice.
 */
export function paintVoiceWave(context: CanvasRenderingContext2D, time: number, colour: string, level?: number) {
  const seconds = time === 0 ? STILL_SECONDS : time / 1000;
  const open = time === 0 ? 1 : clamp01(seconds / 0.6);
  const talk = level === undefined ? 0.72 + 0.28 * Math.sin(seconds * 1.3) : QUIET + (1 - QUIET) * level;
  context.fillStyle = colour;
  for (const cell of cellCentres(WAVE_GRID)) {
    const column = Math.floor(cell.x);
    const beat = Math.abs(Math.sin(seconds * 3.3 + column * 0.75) * 0.6 + Math.sin(seconds * 5.1 - column * 1.3) * 0.4);
    const height = HEIGHTS[column] * open * talk * (0.42 + 0.58 * beat);
    const fill = clamp01(height + 0.6 - Math.abs(cell.y - MIDDLE_ROW));
    context.globalAlpha = 0.45 + 0.55 * fill;
    fillDot(context, cell, (2 + 5.6 * fill) / STEP);
  }
}
