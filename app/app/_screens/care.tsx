"use client";

import { useCallback, useEffect, useState } from "react";
import { Haze } from "@/components/design/Haze";
import { SegmentedSwitch } from "@/components/design/SegmentedSwitch";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { FamilyTab } from "../_components/care/FamilyTab";
import { ReadingsTab } from "../_components/care/ReadingsTab";
import { ScheduleTab } from "../_components/care/ScheduleTab";
import type { CareOverview } from "../_components/care/types";
import { useSavedList } from "../_components/saved/use-saved-list";
import { useText } from "../_components/use-text";

type CareTab = "schedule" | "family" | "readings";

export default function CareScreen() {
  const { isSignedIn = false } = useApp();
  const t = useText();
  const words = t.care;
  const [now] = useState(() => new Date());
  const { list } = useSavedList(now);
  const [tab, setTab] = useState<CareTab>("schedule");
  const [overview, setOverview] = useState<CareOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/care", { cache: "no-store" });
      if (!res.ok) {
        setError(true);
        return;
      }
      setOverview((await res.json()) as CareOverview);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    const fetchInitial = async () => {
      try {
        const res = await fetch("/api/care", { cache: "no-store" });
        if (cancelled) return;
        if (!res.ok) {
          setError(true);
          return;
        }
        setOverview((await res.json()) as CareOverview);
      } catch {
        if (!cancelled) setError(true);
      }
    };
    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  const tabOptions = [
    { value: "schedule" as const, label: words.tabs.schedule },
    { value: "family" as const, label: words.tabs.family },
    { value: "readings" as const, label: words.tabs.readings },
  ];

  return (
    <>
      <Haze size="strip" />
      <BackHeader title={words.title} />
      <main className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] tablet:mx-auto tablet:w-full tablet:max-w-170">
        <div>
          <h1 className="animate-rise text-screen">{words.title}</h1>
          <p className="mt-1 text-body text-ink-secondary">{words.subtitle}</p>
        </div>

        <SegmentedSwitch
          label={words.title}
          options={tabOptions}
          value={tab}
          onChange={setTab}
          onHaze
        />

        {tab === "schedule" && (
          <ScheduleTab
            list={list}
            purchases={overview?.purchases ?? []}
            onRefresh={() => void loadOverview()}
          />
        )}
        {tab === "family" && (
          <FamilyTab
            isSignedIn={isSignedIn}
            data={overview}
            loading={loading}
            error={error}
            onRefresh={() => void loadOverview()}
          />
        )}
        {tab === "readings" && (
          <ReadingsTab
            isSignedIn={isSignedIn}
            readings={overview?.readings ?? []}
            onSaved={() => void loadOverview()}
          />
        )}

        <p className="mt-auto pt-4 text-safety text-ink-secondary">{t.safetyLine}</p>
      </main>
    </>
  );
}
