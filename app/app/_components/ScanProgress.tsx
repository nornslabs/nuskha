"use client";

import { Button } from "@/components/design/Button";
import { TEXT } from "@/lib/text";
import type { ScanStatus } from "./use-scan-flow";

type ScanProgressProps = {
  status: ScanStatus;
  /** The file has not reached the server yet. */
  uploading: boolean;
  summary: string | null;
  timedOut: boolean;
  explanationFailed: boolean;
  onRetryExplanation: () => void;
  onRetry: () => void;
  onStartOver: () => void;
};

/** Where the reading has got to, and what can be done when it stops. */
export function ScanProgress(props: ScanProgressProps) {
  const { status, summary, timedOut } = props;
  const words = TEXT.app;

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-hairline bg-card p-4" aria-live="polite">
      <h2 className="text-medicine">
        {props.uploading ? words.sending : words.status[status === "idle" ? "uploaded" : status]}
      </h2>
      {summary && <p>{summary}</p>}
      {props.explanationFailed && <Button onClick={props.onRetryExplanation}>{words.retryExplanationButton}</Button>}
      {timedOut && <Button onClick={props.onRetry}>{words.retry}</Button>}
      {status === "failed" && (
        <Button variant="white" onClick={props.onStartOver}>{words.anotherPhoto}</Button>
      )}
    </section>
  );
}
