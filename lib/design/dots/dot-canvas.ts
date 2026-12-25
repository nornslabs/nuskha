import type { Grid } from "./dot";

const MAX_FRAME_MS = 100;

export type Frame = {
  context: CanvasRenderingContext2D; // scaled so that 1 is one grid step
  time: number; // ms of motion so far; only counts while the drawing is seen
  delta: number; // ms since the last frame
  still: boolean; // reduced motion: draw the finished state (R2.2)
  colour: (name: "ink" | "card") => string;
};

export type Painter = (frame: Frame) => void;

export type DotDrawing = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  grid: Grid;
  paint: Painter;
  still: boolean;
};

/** Draws one frame at a time, keeping count of the motion seen so far. */
function createDraw({ canvas, context, grid, paint, still }: DotDrawing) {
  const styles = getComputedStyle(canvas);
  const colour: Frame["colour"] = (name) => styles.getPropertyValue(`--color-${name}`);
  let time = 0;

  return (delta: number) => {
    time += delta;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(canvas.width / grid.columns, 0, 0, canvas.height / grid.rows, 0, 0);
    paint({ context, time, delta, still, colour });
  };
}

/** Calls `draw` on every animation frame between `start` and `stop`. */
function createLoop(draw: (delta: number) => void) {
  let previous: number | null = null;
  let request: number | null = null;

  const tick = (now: number) => {
    const delta = previous === null ? 0 : Math.min(now - previous, MAX_FRAME_MS);
    previous = now;
    draw(delta);
    request = requestAnimationFrame(tick);
  };
  return {
    start() {
      request ??= requestAnimationFrame(tick);
    },
    stop() {
      if (request !== null) cancelAnimationFrame(request);
      request = null;
      previous = null;
    },
  };
}

/**
 * Keeps a canvas drawn: sized to the screen, moving only while the page and the
 * canvas can be seen (R2.4). Returns what stops it for good.
 */
export function runDotCanvas(drawing: DotDrawing) {
  const { canvas, still } = drawing;
  const draw = createDraw(drawing);
  const loop = createLoop(draw);
  let onScreen = false;

  const startOrStop = () => {
    if (!onScreen || document.visibilityState === "hidden") loop.stop();
    else if (still) draw(0);
    else loop.start();
  };
  const resize = new ResizeObserver(() => {
    canvas.width = Math.round(canvas.clientWidth * window.devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * window.devicePixelRatio);
    draw(0); // resizing wipes the canvas
  });
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    startOrStop();
  });
  resize.observe(canvas);
  seen.observe(canvas);
  document.addEventListener("visibilitychange", startOrStop);

  return () => {
    loop.stop();
    resize.disconnect();
    seen.disconnect();
    document.removeEventListener("visibilitychange", startOrStop);
  };
}
