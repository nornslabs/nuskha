"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/design/Button";
import { DEMO_SAMPLES, type DemoSample } from "@/lib/demo-samples";
import { TEXT } from "@/lib/text";
import { navigate, stoppedOffline } from "../../_nav/navigation";
import { ErrorAlert } from "../ErrorAlert";
import { fetchDemo, fetchDemoMode } from "./demo-api";

/** The last answer, so that coming back to Home does not move what is on it. */
let lastDemoMode = false;

function useDemoMode() {
  const [on, setOn] = useState(lastDemoMode);

  useEffect(() => {
    let active = true;
    void fetchDemoMode().then((next) => {
      lastDemoMode = next;
      if (active) setOn(next);
    });
    return () => {
      active = false;
    };
  }, []);

  return on;
}

/** R10.4: the three ready-made results, offered while demo mode is on. */
export function DemoChoices() {
  const on = useDemoMode();
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(false);
  const titleId = useId();

  if (!on) return null;

  async function open(sample: DemoSample) {
    if (stoppedOffline()) return;
    setFailed(false);
    setOpening(true);
    try {
      const prescription = await fetchDemo(sample);
      navigate(prescription.status === "rejected" ? "not-prescription" : "medicines", {
        demo: true,
        prescription,
        test: undefined,
        saved: undefined,
        medicine: undefined,
        variant: undefined,
      });
    } catch {
      setFailed(true);
    }
    setOpening(false);
  }

  return (
    <section aria-labelledby={titleId} className="mt-2 flex flex-col gap-1.5">
      {/* One line and one row of buttons, so that Home still fits one screen. */}
      <p className="text-label text-ink-secondary">
        <span id={titleId} role="heading" aria-level={2} className="font-semibold text-ink">{TEXT.demoLabel}</span>
        {" · "}
        {TEXT.demo.hint}
      </p>
      {failed && <ErrorAlert message={TEXT.demo.failed} />}
      <div className="flex flex-wrap gap-1.5">
        {DEMO_SAMPLES.map((sample) => (
          <Button
            key={sample}
            variant="white"
            className="min-h-11! flex-auto px-3! text-label! whitespace-nowrap"
            disabled={opening}
            onClick={() => void open(sample)}
          >
            {TEXT.demo.samples[sample]}
          </Button>
        ))}
      </div>
    </section>
  );
}
