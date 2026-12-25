"use client";

import { AppHeader } from "@/components/AppHeader";
import { Haze } from "@/components/design/Haze";
import { classNames } from "@/lib/design/class-names";
import { TEXT } from "@/lib/text";
import { HomeMessageBox } from "./_components/HomeMessageBox";
import { HomeScreen } from "./_components/HomeScreen";
import { ScanScreen } from "./_components/ScanScreen";
import { useScanFlow } from "./_components/use-scan-flow";

export default function AppPage() {
  const flow = useScanFlow();
  const home = !flow.scan;

  return (
    <div className="relative isolate mx-auto flex w-full max-w-md flex-1 flex-col">
      <Haze size={home ? "top" : "strip"} />
      <AppHeader
        title={TEXT.appName}
        language={home ? { value: flow.language, onChange: flow.setLanguage } : undefined}
        onNewPrescription={flow.startOver}
      />
      {home ? (
        <HomeScreen
          error={flow.error}
          onFile={(file) => void flow.upload(file)}
          savedItems={flow.savedItems}
          onOpenSaved={flow.openSaved}
          onDeleteOne={(item) => void flow.deleteSaved(item)}
          onDeleteAll={() => void flow.deleteAllSaved()}
        />
      ) : (
        <ScanScreen flow={flow} />
      )}
      {/* Under a long explanation it stays at the bottom of the screen. */}
      <footer className={classNames("px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]", !home && "sticky bottom-0 bg-page")}>
        <p className={classNames("px-2 text-safety text-ink-secondary", home && "mb-3")}>{TEXT.safetyLine}</p>
        {home && <HomeMessageBox />}
      </footer>
    </div>
  );
}
