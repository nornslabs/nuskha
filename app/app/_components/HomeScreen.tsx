"use client";

import { useRef, type ChangeEvent } from "react";
import { Button } from "@/components/design/Button";
import { DottedCapsule } from "@/components/design/DottedCapsule";
import { Icon } from "@/components/design/Icon";
import { CAMERA } from "@/components/design/icons";
import type { DeviceSavedPrescription } from "@/lib/saved/device-store";
import { TEXT } from "@/lib/text";
import { ErrorAlert } from "./ErrorAlert";
import { SavedPrescriptionsPanel } from "./SavedPrescriptionsPanel";

const PICTURE = "M4 5h16v14H4ZM4 17l5-5 4 4 3-3 4 4M15.5 9.5h.01";
const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const FILE_TYPES = `${PHOTO_TYPES},application/pdf,.jpg,.jpeg,.png,.webp,.pdf`;

type HomeScreenProps = {
  error: string | null;
  onFile: (file: File) => void;
  savedItems?: DeviceSavedPrescription[];
  onOpenSaved?: (item: DeviceSavedPrescription) => void;
  onDeleteOne?: (item: DeviceSavedPrescription) => void;
  onDeleteAll?: () => void;
};

/** Take photo and Upload, each opening its own hidden file input. */
function FileButtons({ onFile }: Pick<HomeScreenProps, "onFile">) {
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const words = TEXT.home;

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Emptied, so choosing the same file again is still noticed.
    event.currentTarget.value = "";
    if (file) onFile(file);
  }

  return (
    // They wrap when large text leaves no room for both on one line.
    <div className="flex flex-wrap gap-2">
      <Button className="animate-rise flex-[3] [animation-delay:120ms]" onClick={() => camera.current?.click()}>
        <Icon d={CAMERA} />
        {words.takePhoto}
      </Button>
      <Button variant="white" className="animate-rise flex-[2] [animation-delay:240ms]" onClick={() => files.current?.click()}>
        <Icon d={PICTURE} />
        {words.upload}
      </Button>
      <input ref={camera} type="file" accept={PHOTO_TYPES} capture="environment" onChange={pick} hidden />
      <input ref={files} type="file" accept={FILE_TYPES} onChange={pick} hidden />
    </div>
  );
}

export function HomeScreen({
  error,
  onFile,
  savedItems = [],
  onOpenSaved,
  onDeleteOne,
  onDeleteAll,
}: HomeScreenProps) {
  const words = TEXT.home;

  return (
    <main className="flex flex-1 flex-col px-5">
      {/* Shrinks on a short screen, so the buttons stay in view. */}
      <DottedCapsule label={words.capsule} className="mx-auto mt-1 max-w-[42dvh]" />
      <div className="min-h-4 flex-1" />
      <h1 className="animate-rise text-home">
        {words.headline} <span className="block text-ink-faded">{words.headlineFaded}</span>
      </h1>
      <div className="min-h-4 flex-1" />
      {error && <div className="mb-3"><ErrorAlert message={error} /></div>}
      <FileButtons onFile={onFile} />
      {savedItems.length > 0 && onOpenSaved && onDeleteOne && onDeleteAll && (
        <SavedPrescriptionsPanel
          items={savedItems}
          onOpen={onOpenSaved}
          onDeleteOne={onDeleteOne}
          onDeleteAll={onDeleteAll}
        />
      )}
    </main>
  );
}
