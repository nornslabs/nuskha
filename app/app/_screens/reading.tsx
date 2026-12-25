"use client";

// The reading steps, or the error screen for why they stopped. Once the
// explanation is ready, Medicines takes their place.
import { useEffect } from "react";
import { Haze } from "@/components/design/Haze";
import type { SavedPrescription } from "@/lib/records";
import { useApp } from "../_components/app-context";
import { ErrorScreen } from "../_components/ErrorScreen";
import { problemOf, tryAgain } from "../_components/reading-problem";
import { ReadingView } from "../_components/ReadingView";
import { SavedElsewhere } from "../_components/SavedElsewhere";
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
    savedIn: null,
    uploadFailed: false,
    explanation: null,
  };
}

/** True while leaving would lose work the patient is waiting for. */
function isBeingRead({ uploading, scan, explanation, error, savedIn, timedOut, status }: ScanFlow) {
  if (uploading) return true;
  const stopped = error !== null || savedIn !== null || timedOut || status === "rejected" || status === "failed";
  return scan !== null && !explanation && !stopped;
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

  const problem = problemOf(shown);

  // Nothing is being read, for example after New prescription and then Forward.
  if (!sample && !flow.scan && !flow.uploading && !flow.uploadFailed) return <Home />;

  function startOver() {
    flow.startOver();
    goToStart();
  }

  // Only the background for the moment before Not a prescription takes over.
  if (refused) return <Haze />;

  if (shown.savedIn && !explained) return <SavedElsewhere language={shown.savedIn} onTryAgain={flow.resume} />;

  // `explained` holds the steps for the moment before Medicines takes over.
  if (problem && !explained) {
    return (
      <ErrorScreen
        kind={problem}
        notice={problem === "slow-reading" ? shown.error : null}
        onTryAgain={() => tryAgain(flow)}
        onAnotherPhoto={startOver}
      />
    );
  }

  // A sample stays on the steps: it has no explanation to move on with.
  // Cancelling a sample must not forget the real prescription.
  return <ReadingView flow={shown} sample={entry.data.test === true} onCancel={sample ? goToStart : startOver} />;
}
