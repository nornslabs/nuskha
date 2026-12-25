import ExplanationPlayer from "@/components/ExplanationPlayer";
import { getSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { ConversationPanel } from "./ConversationPanel";
import { ErrorAlert } from "./ErrorAlert";
import { ScanProgress } from "./ScanProgress";
import { SendToFamilyPanel } from "./SendToFamilyPanel";
import type { useScanFlow } from "./use-scan-flow";

/** Everything after a file is sent: progress, then the explanation. */
export function ScanScreen({ flow }: { flow: ReturnType<typeof useScanFlow> }) {
  const { scan, explanation, error, status } = flow;
  if (!scan) return null;

  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-2">
      <h1 className="text-section">{TEXT.app.intro}</h1>
      {error && <ErrorAlert message={error} />}
      {explanation ? (
        <>
          <ExplanationPlayer id={scan.id} secret={scan.secret} {...explanation} />
          <SendToFamilyPanel
            id={scan.id}
            secret={scan.secret}
            initialPerson={getSavedPrescription(scan.id)?.person ?? null}
          />
          <ConversationPanel
            id={scan.id}
            secret={scan.secret}
            language={explanation.language}
            medicines={explanation.medicines}
          />
        </>
      ) : (
        <ScanProgress
          status={status}
          summary={flow.summary}
          timedOut={flow.timedOut}
          explanationFailed={status === "ready" && error !== null}
          onRetryExplanation={flow.retryExplanation}
          onRetry={() => void flow.retry()}
          onReadAnyway={() => void flow.readAnyway()}
          onStartOver={flow.startOver}
        />
      )}
    </main>
  );
}
