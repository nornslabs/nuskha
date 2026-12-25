// Which error screen a stopped reading needs, and what its Try again does.
import type { ErrorKind } from "@/lib/error-speech";
import type { ScanFlow } from "./use-scan-flow";

export function problemOf({ uploadFailed, timedOut, status, error }: ScanFlow): ErrorKind | null {
  if (uploadFailed) return "upload-failed";
  // A refused photo has a screen of its own.
  if (status === "rejected") return null;
  if (timedOut) return "slow-reading";
  return status === "failed" || error ? "went-wrong" : null;
}

export function tryAgain(flow: ScanFlow) {
  const { photo, status, uploadFailed, timedOut } = flow;
  if (timedOut) return void flow.retry();
  if (!uploadFailed && status !== "failed") return flow.resume();
  // The same file again. After a reload it is gone, so another has to be chosen.
  if (photo) return void flow.upload(photo.file);
  flow.startOver();
}
