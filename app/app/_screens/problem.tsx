"use client";

// The error screens as the test menu opens them. In use, Reading shows them.
import { ERROR_KINDS } from "@/lib/error-speech";
import { useApp } from "../_components/app-context";
import { ErrorScreen } from "../_components/ErrorScreen";
import { goToStart } from "../_nav/navigation";

export default function Problem() {
  const { entry } = useApp();
  const kind = ERROR_KINDS.find((name) => name === entry.data.variant) ?? "went-wrong";

  return <ErrorScreen kind={kind} onTryAgain={goToStart} onAnotherPhoto={goToStart} />;
}
