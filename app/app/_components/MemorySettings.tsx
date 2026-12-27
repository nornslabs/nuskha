"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/design/Button";
import { SegmentedSwitch } from "@/components/design/SegmentedSwitch";
import type { MemoryFactRecord } from "@/lib/services/types";
import { TEXT } from "@/lib/text";

const copy = TEXT.settings.memory;
const SWITCH_OPTIONS = [
  { value: "off" as const, label: copy.off },
  { value: "on" as const, label: copy.on },
];

/** Settings section for "What Nuskha remembers" (B4, R12.35, R12.38). */
export function MemorySettings() {
  const [enabled, setEnabled] = useState(false);
  const [facts, setFacts] = useState<MemoryFactRecord[]>([]);
  const [askDelete, setAskDelete] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/memory")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { memoryEnabled?: boolean; facts?: MemoryFactRecord[] } | null) => {
        if (!active || !data) return;
        setEnabled(Boolean(data.memoryEnabled));
        setFacts(Array.isArray(data.facts) ? data.facts : []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      active = false;
    };
  }, []);

  async function toggle(next: "on" | "off") {
    const nextEnabled = next === "on";
    setEnabled(nextEnabled);
    const res = await fetch("/api/memory", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ memoryEnabled: nextEnabled }),
    });
    if (res.ok && !nextEnabled && facts.length > 0) {
      setAskDelete(true);
    } else if (nextEnabled) {
      setAskDelete(false);
    }
  }

  async function deleteAllSaved() {
    const res = await fetch("/api/memory", { method: "DELETE" });
    if (res.ok) {
      setFacts([]);
      setAskDelete(false);
    }
  }

  async function deleteOne(id: string) {
    const res = await fetch(`/api/memory/${id}`, { method: "DELETE" });
    if (res.ok) {
      setFacts((prev) => prev.filter((item) => item.id !== id));
    }
  }

  const grouped = new Map<string, MemoryFactRecord[]>();
  for (const fact of facts) {
    const list = grouped.get(fact.person) ?? [];
    list.push(fact);
    grouped.set(fact.person, list);
  }

  return (
    <section aria-label={copy.heading} className="flex flex-col gap-3 border-t border-hairline pt-4">
      <SegmentedSwitch
        label={copy.heading}
        options={SWITCH_OPTIONS}
        value={enabled ? "on" : "off"}
        onChange={toggle}
      />
      {askDelete && (
        <div role="status" className="flex flex-col gap-2 rounded-2xl border border-line bg-tint p-3">
          <p className="text-body">{copy.askDeleteOnOff}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="tint" onClick={() => void deleteAllSaved()}>
              {copy.deleteSaved}
            </Button>
            <Button variant="white" onClick={() => setAskDelete(false)}>
              {copy.keepSaved}
            </Button>
          </div>
        </div>
      )}
      {loaded && facts.length === 0 ? (
        <p className="text-label text-ink-secondary">{copy.empty}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {[...grouped.entries()].map(([person, items]) => (
            <div key={person} className="flex flex-col gap-1.5">
              <p className="text-label font-semibold text-ink-secondary">{person}</p>
              <ul className="flex flex-col gap-1.5">
                {items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-hairline px-3 py-2">
                    <span className="min-w-0 flex-1 text-body">{item.fact}</span>
                    <button
                      type="button"
                      onClick={() => void deleteOne(item.id)}
                      className="text-label shrink-0 rounded-full border border-line px-2.5 py-1 text-coral-text hover:bg-tint"
                    >
                      {copy.deleteFact}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
