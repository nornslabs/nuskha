import { beforeEach, describe, expect, test, vi } from "vitest";
import { runDotCanvas, type Frame } from "@/lib/design/dots/dot-canvas";

// The browser's frame clock and observers, stood in for so a test can drive them.
let frames: FrameRequestCallback[];
let show: (visible: boolean) => void;
let resize: () => void;
let page: EventTarget & { visibilityState: string };

beforeEach(() => {
  frames = [];
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", { devicePixelRatio: 2 });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (name: string) => name }));
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  vi.stubGlobal("IntersectionObserver", class {
    constructor(notify: (entries: { isIntersecting: boolean }[]) => void) {
      show = (isIntersecting) => notify([{ isIntersecting }]);
    }
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal("ResizeObserver", class {
    constructor(notify: () => void) {
      resize = notify;
    }
    observe() {}
    disconnect() {}
  });
});

function run(still = false) {
  const painted: Pick<Frame, "time" | "delta" | "still">[] = [];
  const canvas = { width: 0, height: 0, clientWidth: 100, clientHeight: 50 };
  const stop = runDotCanvas({
    canvas: canvas as HTMLCanvasElement,
    context: { setTransform() {}, clearRect() {} } as unknown as CanvasRenderingContext2D,
    grid: { columns: 2, rows: 1 },
    still,
    paint: ({ time, delta, still }) => painted.push({ time, delta, still }),
  });
  return { painted, canvas, stop };
}

/** Runs the frames that are waiting, at the time `now`. */
const step = (now: number) => frames.splice(0).forEach((frame) => frame(now));

function setVisibility(state: string) {
  page.visibilityState = state;
  page.dispatchEvent(new Event("visibilitychange"));
}

describe("dotted canvas", () => {
  test("sizes the canvas to the screen's pixels", () => {
    const { canvas } = run();
    resize();
    expect([canvas.width, canvas.height]).toEqual([200, 100]);
  });

  test("counts only the motion that is seen, without long jumps", () => {
    const { painted } = run();
    show(true);
    step(1000);
    step(1016);
    step(9000);
    expect(painted.map((frame) => frame.time)).toEqual([0, 16, 116]);
  });

  test("stops while the page or the canvas is hidden, then carries on", () => {
    run();
    show(true);
    expect(frames).toHaveLength(1);
    setVisibility("hidden");
    expect(frames).toHaveLength(0);
    setVisibility("visible");
    expect(frames).toHaveLength(1);
    show(false);
    expect(frames).toHaveLength(0);
  });

  test("draws once and does not loop with reduced motion", () => {
    const { painted } = run(true);
    show(true);
    expect(painted).toEqual([{ time: 0, delta: 0, still: true }]);
    expect(frames).toHaveLength(0);
  });

  test("stops for good when the drawing is removed", () => {
    const { stop } = run();
    show(true);
    stop();
    setVisibility("visible");
    expect(frames).toHaveLength(0);
  });
});
