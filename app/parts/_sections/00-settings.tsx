"use client";

import { useReducedMotion } from "@/lib/design/motion";
import { TEXT_SIZES, useTextSize } from "@/lib/design/text-size";
import { Section } from "../_components/Section";

const SIZE_LABELS = { small: "Small", medium: "Medium", large: "Large" };
const MOTION = { still: "Motion: reduced, parts show finished states", moving: "Motion: on" };

export default function Settings() {
  const [textSize, setTextSize] = useTextSize();
  const reducedMotion = useReducedMotion();

  return (
    <Section title="Text size">
      <div role="group" aria-label="Text size" className="flex flex-wrap gap-2">
        {TEXT_SIZES.map((size) => (
          <button
            key={size}
            type="button"
            aria-pressed={size === textSize}
            onClick={() => setTextSize(size)}
            className="text-body min-h-11 rounded-full border border-hairline bg-card px-5 font-semibold aria-pressed:bg-ink aria-pressed:text-card"
          >
            {SIZE_LABELS[size]}
          </button>
        ))}
      </div>
      <p className="text-label text-ink-secondary">{reducedMotion ? MOTION.still : MOTION.moving}</p>
    </Section>
  );
}
