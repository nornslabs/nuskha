"use client";

import { Button } from "@/components/design/Button";
import { DottedCapsule } from "@/components/design/DottedCapsule";
import { Icon } from "@/components/design/Icon";
import { CAMERA } from "@/components/design/icons";
import { TEXT } from "@/lib/text";
import { ErrorAlert } from "./ErrorAlert";
import type { PhotoPickers } from "./use-photo-pickers";

type HomeScreenProps = { error: string | null; pickers: PhotoPickers };

const PICTURE = "M4 5h16v14H4ZM4 17l5-5 4 4 3-3 4 4M15.5 9.5h.01";

/** Take photo and Upload. */
function FileButtons({ pickers }: Pick<HomeScreenProps, "pickers">) {
  const words = TEXT.home;

  return (
    // They wrap when large text leaves no room for both on one line.
    <div className="flex flex-wrap gap-2">
      <Button className="animate-rise flex-[3] [animation-delay:120ms]" onClick={pickers.takePhoto}>
        <Icon d={CAMERA} />
        {words.takePhoto}
      </Button>
      <Button variant="white" className="animate-rise flex-[2] [animation-delay:240ms]" onClick={pickers.upload}>
        <Icon d={PICTURE} />
        {words.upload}
      </Button>
      {pickers.inputs}
    </div>
  );
}

export function HomeScreen({ error, pickers }: HomeScreenProps) {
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
      <FileButtons pickers={pickers} />
    </main>
  );
}
