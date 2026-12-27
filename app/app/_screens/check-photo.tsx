"use client";

import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { CAMERA, TICK } from "@/components/design/icons";
import { StatusIcon, StatusScreen } from "@/components/design/StatusScreen";
import { WIDE } from "@/components/design/wide-layout";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { ErrorAlert } from "../_components/ErrorAlert";
import { PhotoPreview } from "../_components/PhotoPreview";
import { usePhotoPickers, type PhotoPickers } from "../_components/use-photo-pickers";
import { navigate } from "../_nav/navigation";
import { SAMPLE } from "../_sample/prescriptions";
import Home from "./home";

const CAMERA_OFF = `${CAMERA}M4 4l16 16`;

/** R3.8 */
function CameraOff({ pickers }: { pickers: PhotoPickers }) {
  const { cameraOff } = TEXT.checkPhoto;

  return (
    <main className="flex min-h-dvh flex-col">
      <StatusScreen
        header={<div className="-m-5"><BackHeader /></div>}
        picture={<StatusIcon d={CAMERA_OFF} />}
        headline={cameraOff.headline}
        sentence={cameraOff.sentence}
        primary={{ children: cameraOff.primary, onClick: pickers.upload }}
        secondary={{ children: cameraOff.secondary, onClick: pickers.openCamera }}
      />
      {pickers.inputs}
    </main>
  );
}

/** What to look for in the photo, and the two ways on. */
function Questions({
  pickers,
  addPickers,
  pageCount,
  onUse,
}: {
  pickers: PhotoPickers;
  addPickers: PhotoPickers;
  pageCount: number;
  onUse: () => void;
}) {
  const { flow } = useApp();
  const words = TEXT.checkPhoto;

  return (
    <div
      className={classNames(
        "flex flex-col gap-3 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] wrap-break-word",
        WIDE.words,
      )}
    >
      <h1 className={classNames("text-screen", WIDE.headline)}>{words.question}</h1>
      <ul className="text-body mb-2 flex flex-col gap-1">
        {words.checks.map((check) => (
          <li key={check} className="flex items-start gap-3">
            <span className="flex h-[1.5em] items-center">
              <Icon d={TICK} className="size-4 fill-none stroke-coral stroke-[2.5]" />
            </span>
            {check}
          </li>
        ))}
      </ul>
      {flow.error && <ErrorAlert message={flow.error} />}
      <Button onClick={onUse}>
        {pageCount > 1 ? words.useMultiple(pageCount) : words.use}
      </Button>
      {pageCount > 0 && pageCount < 5 && (
        <Button variant="white" className="border border-line" onClick={addPickers.upload}>
          {TEXT.scan.addPageCount(pageCount)}
        </Button>
      )}
      <Button variant="text" onClick={flow.photo?.source === "files" ? pickers.upload : pickers.takePhoto}>
        {words.again}
      </Button>
      {pickers.inputs}
      {addPickers.inputs}
    </div>
  );
}

export default function CheckPhoto() {
  const { entry, flow } = useApp();
  const pickers = usePhotoPickers();
  const addPickers = usePhotoPickers({ mode: "add" });
  const words = TEXT.checkPhoto;
  const sample = entry.data.test === true;
  const { photo, photos } = flow;

  if (entry.data.variant === "camera-refused") return <CameraOff pickers={pickers} />;

  // The file is gone, for example after a reload.
  if (!photo && !sample) return <Home />;

  function use() {
    if (sample) return navigate("reading", { prescription: SAMPLE.reading });
    if (photos.length > 0) {
      void flow.upload(
        photos.length === 1 ? photos[0].file : photos.map((p) => p.file),
        photos[0]?.conversationId ?? null,
      );
    }
  }

  return (
    <main className={classNames("flex min-h-dvh flex-col", WIDE.screen)}>
      {/* The haze ends where the words begin, at any text size (R2.5). */}
      <div className={classNames("relative isolate flex flex-1 flex-col", WIDE.picture)}>
        <Haze size="fill" />
        <BackHeader title={words.title} className={WIDE.header} />
        <div className="px-14 py-5 tablet:px-5">
          <div data-photo className="overflow-hidden rounded-2xl border border-hairline bg-card shadow-lg tablet:mx-auto tablet:max-w-82.5">
            <PhotoPreview file={photo?.file ?? null} sample={sample} />
          </div>
          {photos.length > 1 && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {photos.map((item, idx) => (
                <div
                  key={`${item.file.name}-${idx}`}
                  className="flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-2.5 py-1 text-label"
                >
                  <span>{TEXT.scan.pageLabel(idx + 1)}</span>
                  <button
                    type="button"
                    aria-label={TEXT.scan.removePage(idx + 1)}
                    onClick={() => flow.removePage(idx)}
                    className="text-ink-secondary hover:text-ink"
                  >
                    {TEXT.scan.dismissSymbol}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <Questions pickers={pickers} addPickers={addPickers} pageCount={photos.length} onUse={use} />
    </main>
  );
}
