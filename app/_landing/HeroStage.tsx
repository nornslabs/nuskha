"use client";

import { useEffect, useRef, useState } from "react";
import { classNames } from "@/lib/design/class-names";
import { DOSE_TIMES, doseLabel } from "@/lib/design/medicine-lines";
import { TEXT } from "@/lib/text";
import styles from "./Hero.module.css";
import cardStyles from "./HeroCard.module.css";

const words = TEXT.landing.hero;
const { shortTimes } = TEXT.medicine;

const MEDICINES = [
  {
    paper: "Pantoprazole 40  1-0-0 BF × 15 d",
    name: "Pantoprazole",
    mg: "40 mg",
    food: "Before food",
    days: "15 days",
    on: [1, 0, 0] as const,
    say: "Take one tablet in the morning, before food, for 15 days.",
    q: "Is it before food?",
    a: "Yes. One tablet every morning, before food.",
    unclear: false,
  },
  {
    paper: "Metformin 500  1-0-1 PC × 30 d",
    name: "Metformin",
    mg: "500 mg",
    food: "After food",
    days: "30 days",
    on: [1, 0, 1] as const,
    say: "Take one tablet in the morning and one at night, after food, for 30 days.",
    q: "How many days?",
    a: "30 days.",
    unclear: false,
  },
  {
    paper: "Telmisartan 40  1-0-0 × ~~",
    name: "Telmisartan",
    mg: "40 mg",
    food: "Morning",
    days: "days not clear",
    on: [1, 0, 0] as const,
    say: "Take one tablet in the morning. The number of days is not clear.",
    q: "How many days?",
    a: "Your prescription does not say this clearly. Please ask your pharmacist.",
    unclear: true,
  },
] as const;

const PHASE_DELAY_MS: Record<number, number> = {
  [-1]: 850,
  0: 1700,
  1: 1900,
  2: 3800,
  3: 3600,
};

function drawField(canvas: HTMLCanvasElement, t: number, pointer: { x: number; y: number } | null) {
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

  const s = 13;
  const k = Math.min(1, w / 640);
  const a = -0.72 + 0.1 * Math.sin(t * 0.5);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const cx = w / 2;
  const cy = h / 2;
  const L = 165 * k;
  const R = 128 * k;

  for (let y = 7; y < h; y += s) {
    for (let x = 7; x < w; x += s) {
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * ca + dy * sa;
      const v = -dx * sa + dy * ca;
      const q = Math.hypot(u - Math.max(-L, Math.min(L, u)), v);
      const edge = Math.max(0, 1 - Math.hypot(dx / (w * 0.5), dy / (h * 0.5)));
      if (edge <= 0) continue;

      let m = Math.max(0, Math.min(1, (R - q) / 46));
      m = m * m * (3 - 2 * m);
      const ripple = 0.5 + 0.5 * Math.sin(q * 0.045 - t * 1.6);
      const born = Math.max(0, Math.min(1, t * 1.3 - Math.hypot(dx, dy) / 330));
      let r = 0.8 + m * (2.2 + 2 * ripple);
      if (pointer) {
        r += Math.max(0, 1 - Math.hypot(x - pointer.x, y - pointer.y) / 85) * 2.6;
      }

      g.globalAlpha = born * Math.min(1, edge * 2.4) * (0.3 + 0.62 * m);
      g.fillStyle = m < 0.03 ? "#b98f80" : u > 0 ? "#e4581f" : "#ffffff";
      g.beginPath();
      g.arc(x, y, r * (0.4 + 0.6 * born), 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

function drawWave(canvas: HTMLCanvasElement, t: number) {
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, 640, 640);
  g.fillStyle = "#dc5426";
  const n = 32;
  const rows = 4;
  const s = 10;
  const lo = 1.1;
  const hi = 2.6;
  const mid = (rows - 1) / 2;

  for (let i = 0; i < n; i += 1) {
    const e =
      (0.25 + 0.75 * Math.abs(Math.sin(i * 0.55 - t * 2.1) * 0.6 + Math.sin(i * 1.1 + t * 3.1) * 0.4)) *
      Math.sin(((i + 0.5) / n) * Math.PI) ** 0.5 *
      mid *
      1.15;
    for (let j = 0; j < rows; j += 1) {
      const m = Math.max(0, Math.min(1, e + 0.6 - Math.abs(j - mid)));
      g.globalAlpha = 0.28 + 0.72 * m;
      g.beginPath();
      g.arc(i * s + s / 2, j * s + s / 2, lo + (hi - lo) * m, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

/** Animated hero stage with dotted capsule field, scanning card cycle, and voice wave. */
export function HeroStage() {
  const [med, setMed] = useState(1);
  const [phase, setPhase] = useState(3);
  const fieldRef = useRef<HTMLCanvasElement | null>(null);
  const waveRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const visibleRef = useRef(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let timer = 0;
    let last = 0;
    let alive = true;
    const t0 = performance.now();

    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) visibleRef.current = entry.isIntersecting;
    });
    if (fieldRef.current) io.observe(fieldRef.current);

    let currentPhase = 3;
    const step = () => {
      if (!alive) return;
      const next = currentPhase === 3 ? -1 : currentPhase + 1;
      currentPhase = next;
      if (next === 0) {
        setMed((prev) => (prev + 1) % MEDICINES.length);
      }
      setPhase(next);
      timer = window.setTimeout(step, PHASE_DELAY_MS[next] ?? 2000);
    };

    const loop = (now: number) => {
      if (!alive) return;
      if (!last || now - last > 30) {
        last = now;
        const elapsed = (now - t0) / 1000;
        if (fieldRef.current && visibleRef.current) {
          drawField(fieldRef.current, elapsed, pointerRef.current);
        }
        if (waveRef.current) {
          drawWave(waveRef.current, elapsed);
        }
      }
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      if (mq.matches) {
        setPhase(3);
        setMed(1);
        if (fieldRef.current) drawField(fieldRef.current, 3, null);
        if (waveRef.current) drawWave(waveRef.current, 3);
        return;
      }
      raf = requestAnimationFrame(loop);
      timer = window.setTimeout(step, 3200);
    };

    start();
    mq.addEventListener("change", start);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      io.disconnect();
      mq.removeEventListener("change", start);
    };
  }, []);

  const m = MEDICINES[med];
  const foldStyle = (n: number) => ({
    gridTemplateRows: phase >= n ? "1fr" : "0fr",
    opacity: phase >= n ? 1 : 0,
  });

  return (
    <div
      className={styles.stage}
      onPointerMove={(e) => {
        const canvas = fieldRef.current;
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
      <canvas ref={fieldRef} className={styles.field} aria-hidden="true" />
      <div role="group" aria-label={words.card} className={cardStyles.card}>
        <div className={cardStyles.paper}>
          <p className={cardStyles.onPaper}>{words.onPaper}</p>
          <p className={cardStyles.handwriting}>{m.paper}</p>
          {phase === 0 && <div className={cardStyles.scan} aria-hidden="true" />}
        </div>

        <div className={cardStyles.fold} style={foldStyle(1)}>
          <div className={cardStyles.foldInner}>
            <div className={classNames(cardStyles.part, cardStyles.meaning)}>
              <div>
                <p className={cardStyles.name}>
                  {m.name} <span className={cardStyles.strength}>{m.mg}</span>
                </p>
                <p className={cardStyles.how}>
                  {words.food(m.food)}
                  {" "}
                  <span className={classNames(cardStyles.days, m.unclear && cardStyles.unclear)}>
                    {m.days}
                  </span>
                </p>
              </div>
              <div className={cardStyles.times}>
                {DOSE_TIMES.map((time, idx) => (
                  <span
                    key={time}
                    role="img"
                    aria-label={doseLabel(time, m.on[idx], "tablet")}
                    className={cardStyles.time}
                  >
                    <span
                      data-dot={m.on[idx] ? "filled" : "empty"}
                      className={cardStyles.dot}
                      style={{ transform: `scale(${phase >= 1 || !m.on[idx] ? 1 : 0})` }}
                    />
                    {shortTimes[time]}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className={cardStyles.fold} style={foldStyle(2)}>
          <div className={cardStyles.foldInner}>
            <div className={cardStyles.part}>
              <canvas ref={waveRef} width={640} height={84} aria-hidden="true" className={cardStyles.wave} />
              <p className={cardStyles.spoken}>
                {m.say.split(" ").map((word, idx) => (
                  <span
                    key={`${med}-${idx}`}
                    className={cardStyles.wordFade}
                    style={{
                      opacity: phase >= 2 ? 1 : 0,
                      transitionDelay: phase === 2 ? `${(0.4 + idx * 0.13).toFixed(2)}s` : "0s",
                    }}
                  >
                    {word}
                    {" "}
                  </span>
                ))}
              </p>
            </div>
          </div>
        </div>

        <div className={cardStyles.fold} style={foldStyle(3)}>
          <div className={cardStyles.foldInner}>
            <div className={classNames(cardStyles.part, cardStyles.ask)}>
              <p className={cardStyles.question}>{m.q}</p>
              <p className={cardStyles.answer}>{m.a}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
