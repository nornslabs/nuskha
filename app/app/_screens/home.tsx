"use client";

import { AppHeader } from "@/components/AppHeader";
import { Haze } from "@/components/design/Haze";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { HomeMessageBox } from "../_components/HomeMessageBox";
import { HomeScreen } from "../_components/HomeScreen";
import { InstallOffer } from "../_components/InstallOffer";
import { useFileDrop } from "../_components/use-file-drop";
import { useMinWidth } from "../_components/use-min-width";
import { usePhotoPickers } from "../_components/use-photo-pickers";
import { goToStart, navigate, useSheet } from "../_nav/navigation";

export default function Home() {
  const { flow } = useApp();
  const sheet = useSheet("language");
  const pickers = usePhotoPickers();
  // R8.7. An open sheet is in the way, so nothing is taken from behind it.
  const large = useMinWidth("large");
  useFileDrop(large && !sheet.open && !pickers.webcamOpen, (file) => pickers.take(file, "files"));

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    <>
      <Haze />
      <AppHeader
        title={TEXT.appName}
        titleInMenu
        language={{
          value: flow.language,
          onChange: flow.setLanguage,
          open: sheet.open,
          onOpen: () => sheet.show(),
          onClose: sheet.close,
        }}
        onNewPrescription={startOver}
        onMenu={() => navigate("saved")}
      />
      <HomeScreen error={flow.error} pickers={pickers} />
      {/* A wider screen puts the safety line under the message box. */}
      <footer className="flex flex-col px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] tablet:mx-auto tablet:w-full tablet:max-w-170 tablet:px-6">
        <InstallOffer />
        <p className="mb-3 px-2 text-safety text-ink-secondary tablet:order-last tablet:mt-3 tablet:mb-0 tablet:text-center">
          {TEXT.safetyLine}
        </p>
        <HomeMessageBox onAdd={pickers.upload} />
      </footer>
    </>
  );
}
