// The shapes of the live design, on its 390 x 844 phone screen. Back to front.
export type HazeShape = { drift: 0 | 1 | 2 | 3; fill: string } & (
  | { path: string }
  | { ellipse: readonly [cx: number, cy: number, rx: number, ry: number] }
);

const TOP: readonly HazeShape[] = [
  { drift: 0, fill: "#f5b9ae", path: "M-90 -90H480V600C410 580 345 490 300 385C268 305 170 262 -90 238Z" },
  { drift: 1, fill: "#ee6f42", ellipse: [235, 150, 190, 120] },
  { drift: 2, fill: "#e4581f", ellipse: [330, 120, 80, 110] },
  { drift: 3, fill: "#f8e6cf", ellipse: [40, 10, 90, 50] },
];

const STRIP: readonly HazeShape[] = [
  { drift: 0, fill: "#f5b9ae", path: "M-90 -90H480V190C360 170 300 110 200 100C110 92 20 100 -90 92Z" },
  { drift: 1, fill: "#ee6f42", ellipse: [300, 20, 170, 70] },
  { drift: 2, fill: "#f8e6cf", ellipse: [30, 0, 90, 40] },
];

const VOICE: readonly HazeShape[] = [
  { drift: 0, fill: "#f2a08c", path: "M-90 -90H480V640C390 700 300 640 200 670C100 700 10 690 -90 610Z" },
  { drift: 1, fill: "#ec6636", ellipse: [210, 400, 210, 210] },
  { drift: 2, fill: "#dd4f1a", ellipse: [330, 330, 110, 160] },
  { drift: 3, fill: "#f8e0cc", ellipse: [60, 30, 150, 90] },
];

/** top (home), fill (status screens: the home shapes, fitted to their box), strip (chat, settings), most (voice). */
export const HAZE_SHAPES = { top: TOP, fill: TOP, strip: STRIP, most: VOICE };

export type HazeSize = keyof typeof HAZE_SHAPES;
