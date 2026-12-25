import { TEXT } from "@/lib/text";
import { ErrorAlert } from "./ErrorAlert";
import { ScanProgress } from "./ScanProgress";
import type { ScanFlow } from "./use-scan-flow";

/** The progress of a file that has been sent. */
export function ScanScreen({ flow }: { flow: ScanFlow }) {
  const { error, status } = flow;
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-2">
      <h1 className="text-section">{TEXT.app.intro}</h1>
      {error && <ErrorAlert message={error} />}
      <ScanProgress
        status={status}
        uploading={flow.uploading}
        summary={flow.summary}
        timedOut={flow.timedOut}
        explanationFailed={status === "ready" && error !== null}
        onRetryExplanation={flow.retryExplanation}
        onRetry={() => void flow.retry()}
        onReadAnyway={() => void flow.readAnyway()}
        onStartOver={flow.startOver}
      />
    </main>
  );
}
