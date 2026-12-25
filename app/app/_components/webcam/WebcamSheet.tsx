"use client";

// The webcam's live view, and the button that takes the photo (R8.8).
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { CAMERA } from "@/components/design/icons";
import { Sheet } from "@/components/design/Sheet";
import { TEXT } from "@/lib/text";
import { ErrorAlert } from "../ErrorAlert";

type Handlers = {
  onPhoto: (file: File) => void;
  /** The browser would not let the camera be used. */
  onRefused: () => void;
};

/** Enough to read small print, and far under the upload limit as a JPEG. */
const CONSTRAINTS: MediaStreamConstraints = {
  video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: { ideal: "environment" } },
  audio: false,
};
const JPEG_QUALITY = 0.92;

const isRefusal = (error: unknown) =>
  error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");

/** The camera is on for as long as the caller is in the page. */
function useCameraStream(onRefused: () => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const refused = useRef(onRefused);

  useEffect(() => {
    refused.current = onRefused;
  });

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | null = null;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
        // Closed while the browser was still asking.
        if (closed) return stop();
        if (video.current) video.current.srcObject = stream;
      } catch (error) {
        if (closed) return;
        console.warn("Camera not opened:", error);
        if (isRefusal(error)) refused.current();
        else setFailed(true);
      }
    }
    void start();

    return () => {
      closed = true;
      stop();
    };
  }, []);

  return { video, failed, setFailed };
}

/** The picture now in the view, as a JPEG. Null when the browser cannot make one. */
function captureFrame(source: HTMLVideoElement): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = source.videoWidth;
  canvas.height = source.videoHeight;
  canvas.getContext("2d")?.drawImage(source, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
}

function LiveView({ onPhoto, onRefused }: Handlers) {
  const { video, failed, setFailed } = useCameraStream(onRefused);
  const shutter = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const words = TEXT.checkPhoto.webcam;

  // A disabled button cannot take the focus, so it is given once the picture is there.
  useEffect(() => {
    if (ready) shutter.current?.focus();
  }, [ready]);

  async function shoot() {
    const source = video.current;
    if (!source) return;
    const blob = await captureFrame(source);
    // Closed in the meantime.
    if (!source.isConnected) return;
    if (!blob) {
      console.warn("Webcam photo not made");
      return setFailed(true);
    }
    onPhoto(new File([blob], "webcam.jpg", { type: "image/jpeg" }));
  }

  if (failed) return <ErrorAlert message={words.failed} />;

  return (
    <>
      <video
        ref={video}
        autoPlay
        muted
        playsInline
        aria-label={words.view}
        onLoadedData={() => setReady(true)}
        className="aspect-4/3 max-h-[55dvh] w-full rounded-2xl bg-ink object-contain"
      />
      <Button ref={shutter} disabled={!ready} onClick={() => void shoot()}>
        <Icon d={CAMERA} />
        {words.shoot}
      </Button>
    </>
  );
}

type WebcamSheetProps = Handlers & { open: boolean; onClose: () => void };

export function WebcamSheet({ open, onClose, ...handlers }: WebcamSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={TEXT.checkPhoto.webcam.title}>
      {/* The sheet draws this only while open, so closing it turns the camera off. */}
      <LiveView {...handlers} />
    </Sheet>
  );
}
