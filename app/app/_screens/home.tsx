"use client";

import { AppHeader } from "@/components/AppHeader";
import { Haze } from "@/components/design/Haze";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { HomeMessageBox } from "../_components/HomeMessageBox";
import { HomeScreen } from "../_components/HomeScreen";
import { goToStart, useSheet } from "../_nav/navigation";

export default function Home() {
  const { flow } = useApp();
  const sheet = useSheet("language");

  const upload = (file: File) => void flow.upload(file);

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    <>
      <Haze />
      <AppHeader
        title={TEXT.appName}
        language={{
          value: flow.language,
          onChange: flow.setLanguage,
          open: sheet.open,
          onOpen: () => sheet.show(),
          onClose: sheet.close,
        }}
        onNewPrescription={startOver}
      />
      <HomeScreen error={flow.error} onFile={upload} />
      <footer className="px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
        <p className="mb-3 px-2 text-safety text-ink-secondary">{TEXT.safetyLine}</p>
        <HomeMessageBox onFile={upload} />
      </footer>
    </>
  );
}
