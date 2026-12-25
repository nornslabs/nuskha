"use client";

import { AppHeader } from "@/components/AppHeader";
import { Haze } from "@/components/design/Haze";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { Composer } from "../_components/medicines/Composer";
import { MedicinesView } from "../_components/medicines/MedicinesView";
import { fromSample, type Shown } from "../_components/medicines/shown";
import { useConversation } from "../_components/medicines/use-conversation";
import { goToStart, navigate, useSheet } from "../_nav/navigation";
import Home from "./home";
import Reading from "./reading";

// Send to family (#50) opens its sheet from here.
const notYet = () => {};

function Screen({ shown }: { shown: Shown }) {
  const { entry, flow } = useApp();
  const sheet = useSheet("language");
  const sample = entry.data.prescription;
  const chat = useConversation(shown.scan, shown.language);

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
        onMenu={() => navigate("saved")}
      />
      <MedicinesView shown={shown} chat={chat} variant={entry.data.variant} onRetake={startOver} onSend={notYet} />
      {/* Under a long list it stays at the bottom of the screen. */}
      <footer className="sticky bottom-0 bg-page px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
        <p lang={shown.language.slice(0, 2)} className="mb-3 px-2 text-safety text-ink-secondary">
          {shown.safetyLine || TEXT.safetyLine}
        </p>
        <Composer chat={chat} />
      </footer>
    </>
  );
}

export default function Medicines() {
  const { entry, flow } = useApp();
  const sample = entry.data.prescription;
  if (sample) return <Screen shown={fromSample(sample)} />;

  const { scan, explanation } = flow;
  if (scan && explanation) {
    return <Screen key={scan.id} shown={{ ...explanation, scan, person: null, messages: [] }} />;
  }
  // Still being read, for example after a reload, or nothing at all.
  return scan || flow.uploading ? <Reading /> : <Home />;
}
