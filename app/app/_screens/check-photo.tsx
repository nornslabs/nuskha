"use client";

import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { CAMERA, TICK } from "@/components/design/icons";
import { StatusIcon, StatusScreen } from "@/components/design/StatusScreen";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { ErrorAlert } from "../_components/ErrorAlert";
import { PhotoPreview } from "../_components/PhotoPreview";
import { usePhotoPickers } from "../_components/use-photo-pickers";
import { navigate } from "../_nav/navigation";
import { SAMPLE } from "../_sample/prescriptions";
import Home from "./home";

const CAMERA_OFF = `${CAMERA}M4 4l16 16`;

export default function CheckPhoto() {
  const { entry, flow } = useApp();
  const pickers = usePhotoPickers();
  const words = TEXT.checkPhoto;
  const sample = entry.data.test === true;
  const { photo } = flow;

  // R3.8
  if (entry.data.variant === "camera-refused") {
    const { cameraOff } = words;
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

  // The file is gone, for example after a reload.
  if (!photo && !sample) return <Home />;

  function use() {
    if (sample) return navigate("reading", { prescription: SAMPLE.reading });
    if (photo) void flow.upload(photo.file);
  }

  return (
    <main className="flex min-h-dvh flex-col">
      {/* The haze ends where the words begin, at any text size (R2.5). */}
      <div className="relative isolate flex flex-1 flex-col">
        <Haze size="fill" />
        <BackHeader title={words.title} />
        <div className="px-14 py-5">
          <div className="overflow-hidden rounded-2xl border border-hairline bg-card shadow-lg">
            <PhotoPreview file={photo?.file ?? null} sample={sample} />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] wrap-break-word">
        <h1 className="text-screen">{words.question}</h1>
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
        <Button onClick={use}>{words.use}</Button>
        <Button variant="text" onClick={photo?.source === "files" ? pickers.upload : pickers.takePhoto}>
          {words.again}
        </Button>
        {pickers.inputs}
      </div>
    </main>
  );
}
