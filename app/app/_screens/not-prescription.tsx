"use client";

// The photo was refused: what it looks like, and the two ways on.
import { useEffect } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { CAMERA } from "@/components/design/icons";
import { Sheet } from "@/components/design/Sheet";
import { StatusScreen } from "@/components/design/StatusScreen";
import { DOCUMENT_NAMES } from "@/lib/scan/gate";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { AppNameHeader } from "../_components/AppNameHeader";
import { DemoBadge } from "../_components/demo/DemoBadge";
import { ErrorAlert } from "../_components/ErrorAlert";
import { PhotoPreview } from "../_components/PhotoPreview";
import { usePhotoPickers, type PhotoPickers } from "../_components/use-photo-pickers";
import { closeSheetThen, replaceScreen, useSheet } from "../_nav/navigation";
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
    <div className="w-full max-w-60 tablet:max-w-75 rotate-2 overflow-hidden rounded-2xl bg-card">
      <PhotoPreview file={file} />
    </div>
  );
}

/** Nothing is read until this is confirmed (R3.2). */
function ConfirmReading({ sheet, onConfirm }: { sheet: ReturnType<typeof useSheet>; onConfirm: () => void }) {
  return (
    <Sheet open={sheet.open} onClose={sheet.close} title={TEXT.app.confirmReadingLabel}>
      <p>{TEXT.app.confirmReading}</p>
      <Button onClick={onConfirm}>{TEXT.app.confirmAndRead}</Button>
      <Button variant="text" onClick={sheet.close}>{TEXT.app.cancel}</Button>
    </Sheet>
  );
}

function takeAnother(pickers: PhotoPickers) {
  return {
    children: pickers.hasCamera ? (
      <>
        <Icon d={CAMERA} />
        {TEXT.status.notPrescription.primary}
      </>
    ) : (
      TEXT.checkPhoto.cameraOff.primary
    ),
    onClick: pickers.takePhoto,
  };
}

export default function NotPrescription() {
  const { entry, flow } = useApp();
  const pickers = usePhotoPickers();
  const sheet = useSheet("read-anyway");
  const words = TEXT.status.notPrescription;
  const demo = entry.data.demo === true;
  const sample = demo || entry.data.test === true;
  const refused = flow.status === "rejected";
  // It is being read after all, or its status is not known yet: Reading shows that.
  const movedOn = !sample && !refused && flow.scan !== null;
  useEffect(() => {
    if (movedOn) replaceScreen("reading");
  }, [movedOn]);

  if (!sample && !flow.scan) return <Home />;

  const scanSummary = sample ? TEXT.scan.wrongDocument(DOCUMENT_NAMES.pharmacy_bill) : flow.summary;
  const summary = demo ? (entry.data.prescription?.summary ?? null) : scanSummary;
  const { headline, note } = refusal(summary ?? TEXT.scan.notPrescription);

  function readAnyway() {
    // A sample has nothing to read.
    if (sample) return sheet.close();
    // The sheet goes first: reading may show Offline, which its Back would undo.
    closeSheetThen(() => void flow.readAnyway());
  }

  return (
    <main className="flex min-h-dvh flex-col">
      <StatusScreen
        // AppNameHeader brings its own space.
        header={<div className="-m-5"><AppNameHeader /></div>}
        // High in the haze, as in the design.
        picture={
          <div className="mb-[24dvh] tablet:mb-0 flex w-full justify-center">
            {sample ? <SampleReceipt /> : <Refused file={flow.photo?.file ?? null} />}
          </div>
        }
        headline={headline}
        sentence={note ? `${note} ${words.sentence}` : words.sentence}
        notice={
          !sample && flow.error ? (
            <ErrorAlert message={flow.error} />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {demo && <DemoBadge />}
              <p
                role="status"
                className="text-label inline-flex rounded-full border border-warning bg-tint px-3 py-1 font-semibold text-warning"
              >
                Stopped before reading — not a prescription
              </p>
            </div>
          )
        }
        primary={takeAnother(pickers)}
        // There is no photo behind a ready-made one to read after all.
        secondary={demo ? undefined : { children: words.secondary, onClick: () => sheet.show() }}
      />
      {pickers.inputs}
      <ConfirmReading sheet={sheet} onConfirm={readAnyway} />
    </main>
  );
}
