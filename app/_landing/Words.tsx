"use client";

import { useEffect, useRef, useState } from "react";
import { classNames } from "@/lib/design/class-names";
import { DOSE_TIMES } from "@/lib/design/medicine-lines";
import { TEXT } from "@/lib/text";
import { Glow } from "./Glow";
import page from "./Page.module.css";
import styles from "./Words.module.css";

const words = TEXT.landing.how;
const HEADLINE = "how-headline";

const PAPER_WORDS = [
  ["Pantoprazole 40", "1-0-0", "BF", "× 15 d"],
  ["Metformin 500", "1-0-1", "PC", "× 30 d"],
  ["Telmisartan 40", "1-0-0", "", "× ~~"],
] as const;

const TABLE_VALUES = [
  ["Pantoprazole 40 mg", "Morning", "Before food", "15 days"],
  ["Metformin 500 mg", "Morning and night", "After food", "30 days"],
  ["Telmisartan 40 mg", "Morning", "Food not written", "Days not clear"],
] as const;

const PLAIN_LABELS = [
  ["Pantoprazole, 40 mg", "One tablet in the morning", "Take it before food", "For 15 days"],
  ["Metformin, 500 mg", "One in the morning, one at night", "Take it after food", "For 30 days"],
  ["Telmisartan, 40 mg", "One tablet in the morning", "", "Not clear. Ask your pharmacist"],
] as const;

const DOTS = [
  [1, 0, 0],
  [1, 0, 1],
  [1, 0, 0],
] as const;

const CYCLE_ORDER = [5, 6, 7, 11, 8, 9, 0, 1, 2, 3, 4] as const;

type WirePath = { d: string; x: number; y: number; key: string };

function drawFlow(
  canvas: HTMLCanvasElement,
  t: number,
  pointer: { x: number; y: number } | null,
  ripple: { x: number; y: number; t: number } | null,
  reducedMotion: boolean,
) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== w * 2 || canvas.height !== h * 2) {
    canvas.width = w * 2;
    canvas.height = h * 2;
  }
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, w, h);

  const s = 14;
  const top = w < 960 ? 190 : 215;
  const age = ripple ? (performance.now() - ripple.t) / 1000 : 9;
  const rippleActive = ripple !== null && age < 2.4 && !reducedMotion;
  const ox = (w % s) / 2 + s / 2;

  for (let y = 9; y < h; y += s) {
    const calm = 0.2 + 0.8 * Math.min(1, Math.max(0, (y - top + 70) / 130));
    for (let x = ox; x < w; x += s) {
      const v =
        Math.sin(x * 0.0072 - t * 0.55 + 1.7 * Math.sin(y * 0.0095 + t * 0.32)) * 0.62 +
        Math.sin(y * 0.017 + x * 0.0042 + t * 0.7) * 0.38;
      let m = Math.max(0, Math.min(1, (Math.abs(v) - 0.16) / 0.62));
      m = m * m * (3 - 2 * m) * calm;

      let k = 0;
      if (rippleActive && ripple) {
        const q = Math.hypot(x - ripple.x, y - ripple.y) - age * 330;
        k = Math.exp((-q * q) / 1800) * (1 - age / 2.4) * (0.35 + 0.65 * calm);
      }
      if (pointer) {
        k = Math.max(k, Math.max(0, 1 - Math.hypot(x - pointer.x, y - pointer.y) / 90) * 0.8 * (0.3 + 0.7 * calm));
      }

      const side = Math.min(1, 0.3 + Math.min(x, w - x) / (w * 0.22));
      const a = (0.14 + 0.5 * m + 0.45 * k) * side;
      g.globalAlpha = Math.min(0.95, v > 0 || k > 0.25 ? a : a * 1.5);
      g.fillStyle = v > 0 || k > 0.25 ? "#e4581f" : "#ffffff";
      g.beginPath();
      g.arc(x, y, 0.9 + 2.9 * m + 2.2 * k, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

/** Interactive sample paper with flowing dotted canvas, auto-cycling tokens, and animated SVG wire. */
export function Words() {
  const [first, second] = words.headline;
  const [tok, setTok] = useState(5);
  const [wire, setWire] = useState<WirePath | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const rippleRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const rippleKeyRef = useRef<number | null>(null);
  const pickedRef = useRef(false);
  const cycleTimerRef = useRef<number>(0);
  const visibleRef = useRef(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let last = 0;
    let alive = true;
    const t0 = performance.now();

    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) visibleRef.current = entry.isIntersecting;
    });
    if (canvasRef.current) io.observe(canvasRef.current);

    const scheduleNext = () => {
      window.clearTimeout(cycleTimerRef.current);
      if (pickedRef.current || mq.matches || !alive) return;
      cycleTimerRef.current = window.setTimeout(() => {
        if (!alive || pickedRef.current) return;
        setTok((prev) => {
          const idx = CYCLE_ORDER.indexOf(prev as (typeof CYCLE_ORDER)[number]);
          return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
        });
        scheduleNext();
      }, 2600);
    };

    const loop = (now: number) => {
      if (!alive) return;
      if (!last || now - last > 30) {
        last = now;
        if (canvasRef.current && visibleRef.current) {
          drawFlow(canvasRef.current, (now - t0) / 1000, pointerRef.current, rippleRef.current, mq.matches);
        }
      }
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(cycleTimerRef.current);
      if (mq.matches) {
        if (canvasRef.current) drawFlow(canvasRef.current, 3, null, null, true);
        return;
      }
      raf = requestAnimationFrame(loop);
      scheduleNext();
    };

    start();
    mq.addEventListener("change", start);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(cycleTimerRef.current);
      io.disconnect();
      mq.removeEventListener("change", start);
    };
  }, []);

  useEffect(() => {
    const measure = () => {
      const container = wrapRef.current;
      if (!container) return;
      const wordEl = container.querySelector<HTMLElement>(`[data-t="${tok}"]`);
      const rowEl = container.querySelector<HTMLElement>(`[data-r="${Math.floor(tok / 4)}"]`);
      const cardEl = container.querySelector<HTMLElement>("[data-card]");
      if (!wordEl || !rowEl || !cardEl) return;

      const offsetIn = (el: HTMLElement) => {
        let l = 0;
        let t = 0;
        let node: HTMLElement | null = el;
        while (node && node !== container) {
          l += node.offsetLeft;
          t += node.offsetTop;
          node = node.offsetParent as HTMLElement | null;
        }
        return { l, t, w: el.offsetWidth, h: el.offsetHeight };
      };

      const a = offsetIn(wordEl);
      const q = offsetIn(rowEl);
      const c = offsetIn(cardEl);
      const sx = a.l + a.w / 2;
      const sy = a.t + a.h;
      const gy = sy + 6;
      const mx = c.l - 28;
      const ey = q.t + q.h / 2;
      const d = `M${sx} ${sy}V${gy}H${mx}V${ey}H${c.l}`;

      if (rippleKeyRef.current !== tok) {
        rippleKeyRef.current = tok;
        let ex = 0;
        let ey2 = 0;
        let node: HTMLElement | null = container;
        const parent = canvasRef.current?.parentElement;
        while (node && node !== parent) {
          ex += node.offsetLeft;
          ey2 += node.offsetTop;
          node = node.offsetParent as HTMLElement | null;
        }
        rippleRef.current = { x: ex + sx, y: ey2 + a.t + a.h / 2, t: performance.now() };
      }

      setWire((prev) => (prev && prev.d === d && prev.key === `w${tok}` ? prev : { d, x: c.l, y: ey, key: `w${tok}` }));
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (wrapRef.current) ro.observe(wrapRef.current);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [tok]);

  function pick(next: number) {
    pickedRef.current = true;
    window.clearTimeout(cycleTimerRef.current);
    setTok(next);
  }

  const rowIdx = Math.floor(tok / 4);
  const colIdx = tok % 4;
  const chosenWord = PAPER_WORDS[rowIdx][colIdx];
  const chosenMeaning = PLAIN_LABELS[rowIdx][colIdx];

  return (
    <section
      id="how"
      aria-labelledby={HEADLINE}
      className={styles.section}
      onPointerMove={(e) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const scale = rect.width / (canvas.clientWidth || 1) || 1;
        pointerRef.current = {
          x: (e.clientX - rect.left) / scale,
          y: (e.clientY - rect.top) / scale,
        };
      }}
      onPointerLeave={() => {
        pointerRef.current = null;
      }}
    >
      <Glow className={styles.glow} />
      <canvas ref={canvasRef} className={styles.pattern} aria-hidden="true" />
      <div className={classNames(page.wrap, styles.inner)}>
        <div className={classNames(page.intro, styles.intro)}>
          <h2 id={HEADLINE} className={styles.headline}>
            <span>{first}</span> <span>{second}</span>
          </h2>
          <p className={styles.text}>{words.text}</p>
        </div>

        <div ref={wrapRef} className={styles.cards}>
          <div role="group" aria-label={words.paper} className={styles.paper}>
            {PAPER_WORDS.map((line, i) => (
              <div key={i} className={styles.line}>
                {line.map((text, j) => {
                  if (!text) return null;
                  const k = i * 4 + j;
                  const on = k === tok;
                  return (
                    <button
                      key={k}
                      type="button"
                      data-t={k}
                      aria-pressed={on}
                      className={styles.word}
                      style={{ gridColumn: j + 1 }}
                      onClick={() => pick(k)}
                      onPointerEnter={(e) => {
                        if (e.pointerType === "mouse") pick(k);
                      }}
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {wire && (
            <svg className={styles.svgWire} aria-hidden="true" width="100%" height="100%">
              <g key={wire.key}>
                <path
                  d={wire.d}
                  pathLength={1}
                  className={styles.wirePath}
                  fill="none"
                  stroke="#14151c"
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                />
                <circle cx={wire.x} cy={wire.y} r={3.5} fill="#14151c" />
              </g>
            </svg>
          )}

          <div data-card="1" className={styles.meanings}>
            <div className={styles.chosen} aria-live="polite">
              <div key={`n${tok}`} className={styles.chosenAnim}>
                <p className={styles.chosenWord}>{chosenWord}</p>
                <p className={classNames(styles.chosenMeaning, tok === 11 && styles.unclear)}>{chosenMeaning}</p>
              </div>
            </div>
            <ul>
              {TABLE_VALUES.map((row, i) => (
                <li key={i} data-r={i} className={styles.row}>
                  {row.map((value, j) => {
                    const on = i * 4 + j === tok;
                    const warn = /not/i.test(value);
                    return (
                      <div
                        key={j}
                        data-box={j === 0 ? "name" : undefined}
                        data-chosen={on || undefined}
                        data-unclear={warn || undefined}
                        className={styles.box}
                      >
                        {value}
                        {j === 1 && (
                          <span aria-hidden="true" className={styles.dots}>
                            {DOSE_TIMES.map((time, dIdx) => (
                              <span key={time} data-dot={DOTS[i][dIdx] ? "filled" : "empty"} />
                            ))}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
