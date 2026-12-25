import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { ReadingPhoto } from "@/components/design/ReadingPhoto";
import { StepList, type Step } from "@/components/design/StepList";
import { TEXT } from "@/lib/text";
import { PhotoPreview } from "./PhotoPreview";
import type { ScanFlow } from "./use-scan-flow";

/** The four steps. The one under way comes from what the server has done so far. */
function readingSteps({ status, recording, explanation }: ScanFlow): Step[] {
  const { gate, read, write, record } = TEXT.reading.steps;
  const written = status === "ready" || status === ("explaining" as string);
  const now = explanation ? 4 : recording ? 3 : written ? 2 : status === "reading" ? 1 : 0;
  return [gate, read, write, record].map((label, index) => ({
    label,
    state: index < now ? "done" : index === now ? "now" : "waiting",
  }));
}

type ReadingViewProps = { flow: ScanFlow; sample: boolean; onCancel: () => void };

/** The photo being read, with how far the reading has got. */
export function ReadingView({ flow, sample, onCancel }: ReadingViewProps) {
  return (
    <main className="flex min-h-dvh flex-col">
      {/* The haze ends where the words begin, at any text size (R2.5). */}
      <div className="relative isolate flex flex-1 flex-col">
        <Haze size="fill" />
        <header className="px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-1">
          <span className="text-medicine">{TEXT.appName}</span>
        </header>
        <div className="px-14 py-5">
          <ReadingPhoto className="rounded-2xl border border-hairline bg-card shadow-lg">
            <PhotoPreview file={flow.photo?.file ?? null} sample={sample} />
          </ReadingPhoto>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] wrap-break-word">
        <h1 className="text-screen">{TEXT.reading.title}</h1>
        {flow.summary && <p className="text-body">{flow.summary}</p>}
        <div aria-live="polite">
          <StepList steps={readingSteps(flow)} />
        </div>
        <Button variant="text" onClick={onCancel}>{TEXT.reading.cancel}</Button>
      </div>
    </main>
  );
}
