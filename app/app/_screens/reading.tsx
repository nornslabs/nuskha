"use client";

// The reading steps, or why they stopped. Once the explanation is ready, Medicines takes their place.
import { useEffect } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Haze } from "@/components/design/Haze";
import type { SavedPrescription } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { ReadingView } from "../_components/ReadingView";
import { ScanScreen } from "../_components/ScanScreen";
import type { ScanFlow } from "../_components/use-scan-flow";
import { goToStart, replaceScreen, useHoldBack } from "../_nav/navigation";
import Home from "./home";

/** A sample prescription, shown the way the real flow would show it. */
function sampleFlow(flow: ScanFlow, sample: SavedPrescription): ScanFlow {
  return {
    ...flow,
    scan: { id: sample.id, secret: "" },
    status: sample.status === "explaining" ? "ready" : sample.status,
    summary: sample.summary,
    uploading: false,
    photo: null,
    recording: false,
    timedOut: false,
    error: null,
    explanation: null,
  };
}

/** True while leaving would lose work the patient is waiting for. */
function isBeingRead({ uploading, scan, explanation, error, timedOut, status }: ScanFlow) {
  if (uploading) return true;
  return scan !== null && !explanation && !error && !timedOut && status !== "rejected" && status !== "failed";
}

export default function Reading() {
  const { entry, flow } = useApp();
  const sample = entry.data.prescription;
  const shown = sample ? sampleFlow(flow, sample) : flow;
  useHoldBack(!sample && isBeingRead(flow));
  const explained = !sample && flow.scan !== null && flow.explanation !== null;
  const refused = !sample && flow.scan !== null && flow.status === "rejected";
  useEffect(() => {
    if (explained) replaceScreen("medicines");
    else if (refused) replaceScreen("not-prescription");
  }, [explained, refused]);

  // Nothing is being read, for example after New prescription and then Forward.
  if (!sample && !flow.scan && !flow.uploading) return <Home />;

  function startOver() {
    flow.startOver();
    goToStart();
  }

  // Only the background for the moment before Not a prescription takes over.
  if (refused) return <Haze />;

  // A sample stays on the steps: it has no explanation to move on with.
  // `explained` holds the steps for the moment before Medicines takes over.
  if (explained || isBeingRead(shown)) {
    // Cancelling a sample must not forget the real prescription.
    return <ReadingView flow={shown} sample={entry.data.test === true} onCancel={sample ? goToStart : startOver} />;
  }

  return (
    <>
      <Haze size="strip" />
      <AppHeader title={TEXT.appName} onNewPrescription={startOver} />
      <ScanScreen flow={{ ...shown, startOver }} />
      <footer className="px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
        <p className="px-2 text-safety text-ink-secondary">{TEXT.safetyLine}</p>
      </footer>
    </>
  );
}
