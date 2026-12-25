"use client";

import { AppHeader } from "@/components/AppHeader";
import { Haze } from "@/components/design/Haze";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { HomeMessageBox } from "../_components/HomeMessageBox";
import { MedicinesView } from "../_components/medicines/MedicinesView";
import { fromSample, type Shown } from "../_components/medicines/shown";
import { goToStart, useSheet } from "../_nav/navigation";
import Home from "./home";
import Reading from "./reading";

// Send to family (#50) opens its sheet from here.
const notYet = () => {};

function Screen({ shown }: { shown: Shown }) {
  const { entry, flow } = useApp();
  const sheet = useSheet("language");
  const sample = entry.data.prescription;

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    <>
      <Haze size="strip" />
      <AppHeader
        title={shown.person ?? TEXT.appName}
        language={{
          value: sample?.language ?? flow.language,
          onChange: flow.setLanguage,
          open: sheet.open,
          onOpen: () => sheet.show(),
          onClose: sheet.close,
        }}
        onNewPrescription={startOver}
      />
      <MedicinesView shown={shown} variant={entry.data.variant} onRetake={startOver} onSend={notYet} />
      {/* Under a long list it stays at the bottom of the screen. */}
      <footer className="sticky bottom-0 bg-page px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
        <p lang={shown.language.slice(0, 2)} className="mb-3 px-2 text-safety text-ink-secondary">
          {shown.safetyLine || TEXT.safetyLine}
        </p>
        <HomeMessageBox />
      </footer>
    </>
  );
}

export default function Medicines() {
  const { entry, flow } = useApp();
  const sample = entry.data.prescription;
  if (sample) return <Screen shown={fromSample(sample)} />;

  const { scan, explanation, language } = flow;
  if (scan && explanation) {
    return <Screen shown={{ ...explanation, scan, language, person: null, messages: [] }} />;
  }
  // Still being read, for example after a reload, or nothing at all.
  return scan || flow.uploading ? <Reading /> : <Home />;
}
