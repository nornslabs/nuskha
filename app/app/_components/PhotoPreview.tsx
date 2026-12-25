"use client";

import { useCallback } from "react";
import { TEXT } from "@/lib/text";
import { SamplePaper } from "../_sample/SamplePaper";

const BLANK_LINES = ["w-2/3", "w-full", "w-5/6", "w-full", "w-1/2"];

function Picture({ file }: { file: File }) {
  // The address lives as long as the picture is on screen.
  const show = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  // eslint-disable-next-line @next/next/no-img-element -- a local file, never optimised
  return <img ref={show} alt={TEXT.checkPhoto.photo} className="max-h-[50dvh] w-full object-contain" />;
}

/**
 * The chosen photo. A PDF has no picture, so it is named. With no file, the
 * sample paper for the test menu, else a blank one: the file is gone after a reload.
 */
export function PhotoPreview({ file, sample = false }: { file: File | null; sample?: boolean }) {
  if (sample) return <SamplePaper />;
  if (!file) {
    return (
      <div aria-hidden="true" className="flex min-h-64 flex-col gap-4 p-4">
        {BLANK_LINES.map((width, index) => (
          <span key={index} className={`h-3 rounded-full bg-dot-empty ${width}`} />
        ))}
      </div>
    );
  }
  if (file.type === "application/pdf") {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center gap-2 p-4 text-center">
        <p className="text-medicine">{TEXT.checkPhoto.pdf}</p>
        <p className="text-label text-ink-secondary wrap-anywhere">{file.name}</p>
      </div>
    );
  }
  return <Picture file={file} />;
}
