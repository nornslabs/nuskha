"use client";

import { useCallback, useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import ExplanationPlayer from "@/components/ExplanationPlayer";
import { Haze } from "@/components/design/Haze";
import { classNames } from "@/lib/design/class-names";
import { hasChosenLanguage } from "@/lib/language-store";
import { SAMPLE_PRESCRIPTION, type TestScreenId } from "@/lib/sample-screens";
import { TEXT } from "@/lib/text";
import { HomeMessageBox } from "./_components/HomeMessageBox";
import { HomeScreen } from "./_components/HomeScreen";
import { LanguageScreen } from "./_components/LanguageScreen";
import { ScanScreen } from "./_components/ScanScreen";
import { TestMenuSheet } from "./_components/TestMenuSheet";
import { useScanFlow } from "./_components/use-scan-flow";

const READING_STATUSES = new Set(["uploaded", "checking", "reading", "explaining"]);

export default function AppPage() {
  const flow = useScanFlow();
  const [screen, setScreen] = useState<TestScreenId>("home");
  const [menuOpen, setMenuOpen] = useState(false);

  const navigate = useCallback((next: TestScreenId) => {
    setScreen(next);
    if (typeof window !== "undefined" && next !== "home") {
      window.history.pushState({ ...(window.history.state ?? {}), nuskhaScreen: next }, "");
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("screen");
    if (requested === "language" || requested === "medicines") {
      setScreen(requested);
    } else if (params.get("onboarding") === "1" && !hasChosenLanguage()) {
      setScreen("language");
    }
  }, []);

  const midReading = Boolean(flow.scan && READING_STATUSES.has(flow.status));

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (midReading && !window.history.state?.nuskhaReading) {
      window.history.pushState({ ...(window.history.state ?? {}), nuskhaReading: true }, "");
    }
    const onPopState = (event: PopStateEvent) => {
      if (event.state?.nuskhaSheet) return;
      if (midReading) {
        window.history.pushState({ ...(window.history.state ?? {}), nuskhaReading: true }, "");
        return;
      }
      const next = event.state?.nuskhaScreen as TestScreenId | undefined;
      setScreen(next ?? "home");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [midReading]);

  function handleSelectTestScreen(next: TestScreenId) {
    if (next === "home") {
      flow.startOver();
      setScreen("home");
      return;
    }
    if (next === "language") {
      flow.startOver();
      navigate("language");
      return;
    }
    flow.startOver();
    navigate("medicines");
  }

  const home = !flow.scan && screen === "home";

  return (
    <div className="relative isolate mx-auto flex w-full max-w-md flex-1 flex-col">
      <Haze size={home ? "top" : "strip"} />
      <AppHeader
        title={TEXT.appName}
        language={home ? { value: flow.language, onChange: flow.setLanguage } : undefined}
        onMenu={() => setMenuOpen(true)}
        onNewPrescription={() => {
          flow.startOver();
          setScreen("home");
        }}
      />
      {flow.scan ? (
        <ScanScreen flow={flow} />
      ) : screen === "language" ? (
        <LanguageScreen
          initialLanguage={flow.language}
          onConfirm={(chosen) => {
            flow.setLanguage(chosen);
            setScreen("home");
          }}
        />
      ) : screen === "medicines" ? (
        <main className="flex flex-1 flex-col gap-4 px-5 pt-2">
          <h1 className="text-section">{TEXT.app.intro}</h1>
          <ExplanationPlayer
            id={SAMPLE_PRESCRIPTION.id}
            secret="sample-secret"
            summary={SAMPLE_PRESCRIPTION.explanationSummary ?? SAMPLE_PRESCRIPTION.summary ?? ""}
            safetyLine={SAMPLE_PRESCRIPTION.safetyLine ?? TEXT.safetyLine}
            medicines={SAMPLE_PRESCRIPTION.medicines}
            notSurePrescription={SAMPLE_PRESCRIPTION.notSurePrescription}
            partial={false}
          />
        </main>
      ) : (
        <HomeScreen
          error={flow.error}
          onFile={(file) => void flow.upload(file)}
          savedItems={flow.savedItems}
          onOpenSaved={flow.openSaved}
          onDeleteOne={(item) => void flow.deleteSaved(item)}
          onDeleteAll={() => void flow.deleteAllSaved()}
        />
      )}
      <TestMenuSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onSelect={handleSelectTestScreen}
      />
      {/* Under a long explanation it stays at the bottom of the screen. */}
      <footer className={classNames("px-3 pt-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]", !home && "sticky bottom-0 bg-page")}>
        <p className={classNames("px-2 text-safety text-ink-secondary", home && "mb-3")}>{TEXT.safetyLine}</p>
        {home && <HomeMessageBox />}
      </footer>
    </div>
  );
}
