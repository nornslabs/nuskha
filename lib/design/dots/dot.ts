// Dotted drawings are laid out on a grid; all lengths are in grid steps.
export type Grid = { columns: number; rows: number };
export type Point = { x: number; y: number };

/** Opacity of the small dots of the empty grid. */
export const FAINT_ALPHA = 0.45;
export const FAINT_RADIUS = 0.11;

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The centre of every cell, row by row. */
export function cellCentres({ columns, rows }: Grid): Point[] {
  return Array.from({ length: columns * rows }, (_, i) => ({ x: (i % columns) + 0.5, y: Math.floor(i / columns) + 0.5 }));
}

export function fillDot(context: CanvasRenderingContext2D, { x, y }: Point, radius: number) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}
