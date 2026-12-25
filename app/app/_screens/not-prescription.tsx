"use client";

// The photo was refused: what it looks like, and the two ways on.
import { useEffect } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { CAMERA } from "@/components/design/icons";
import { Sheet } from "@/components/design/Sheet";
import { StatusScreen } from "@/components/design/StatusScreen";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { ErrorAlert } from "../_components/ErrorAlert";
import { PhotoPreview } from "../_components/PhotoPreview";
import { usePhotoPickers } from "../_components/use-photo-pickers";
import { replaceScreen, useSheet } from "../_nav/navigation";
import { SampleReceipt } from "../_sample/SampleReceipt";
import Home from "./home";

/** The server's words for a refusal, as a headline and any note about the file. */
function refusal(summary: string) {
  const { firstPageOnly } = TEXT.scan;
  const noted = summary.startsWith(firstPageOnly);
  const headline = (noted ? summary.slice(firstPageOnly.length) : summary).trim().replace(/\.$/, "");
  return { headline, note: noted ? firstPageOnly : null };
}

/** The patient's own photo. After a reload it is gone, and nothing stands in for it. */
function Refused({ file }: { file: File | null }) {
  if (!file) return null;
  return (
    <div className="w-full max-w-60 rotate-2 overflow-hidden rounded-2xl bg-card">
      <PhotoPreview file={file} />
    </div>
  );
}

export default function NotPrescription() {
  const { entry, flow } = useApp();
  const pickers = usePhotoPickers();
  const sheet = useSheet("read-anyway");
  const words = TEXT.status.notPrescription;
  const sample = entry.data.test === true;
  const refused = flow.status === "rejected";
  // It is being read after all, or its status is not known yet: Reading shows that.
  const movedOn = !sample && !refused && flow.scan !== null;
  useEffect(() => {
    if (movedOn) replaceScreen("reading");
  }, [movedOn]);

  if (!sample && !flow.scan) return <Home />;

  const summary = sample ? TEXT.scan.wrongDocument("a pharmacy bill") : flow.summary;
  const { headline, note } = refusal(summary ?? TEXT.scan.notPrescription);

  function readAnyway() {
    sheet.close();
    // A sample has nothing to read.
    if (!sample) void flow.readAnyway();
  }

  return (
    <main className="flex min-h-dvh flex-col">
      <StatusScreen
        // StatusScreen already leaves space round the header.
        header={<p className="text-medicine">{TEXT.appName}</p>}
        // High in the haze, as in the design.
        picture={
          <div className="mb-[24dvh] flex w-full justify-center">
            {sample ? <SampleReceipt /> : <Refused file={flow.photo?.file ?? null} />}
          </div>
        }
        headline={headline}
        sentence={note ? `${note} ${words.sentence}` : words.sentence}
        notice={
          !sample && flow.error ? (
            <ErrorAlert message={flow.error} />
          ) : (
            <p
              role="status"
              className="text-label inline-flex rounded-full border border-warning bg-tint px-3 py-1 font-semibold text-warning"
            >
              Stopped before reading — not a prescription
            </p>
          )
        }
        primary={{
          children: (
            <>
              <Icon d={CAMERA} />
              {words.primary}
            </>
          ),
          onClick: pickers.takePhoto,
        }}
        secondary={{ children: words.secondary, onClick: () => sheet.show() }}
      />
      {pickers.inputs}
      {/* Nothing is read until this is confirmed (R3.2). */}
      <Sheet open={sheet.open} onClose={sheet.close} title={TEXT.app.confirmReadingLabel}>
        <p>{TEXT.app.confirmReading}</p>
        <Button onClick={readAnyway}>{TEXT.app.confirmAndRead}</Button>
        <Button variant="text" onClick={sheet.close}>{TEXT.app.cancel}</Button>
      </Sheet>
    </main>
  );
}
