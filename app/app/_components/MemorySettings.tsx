"use client";

import { useEffect, useState } from "react";
import type { MemoryFactRecord } from "@/lib/services/types";
import { TEXT } from "@/lib/text";

const copy = TEXT.settings.memory;

/** Settings section for "What Nuskha remembers" (enabled by default, no toggle shown). */
export function MemorySettings() {
  const [facts, setFacts] = useState<MemoryFactRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/memory")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { facts?: MemoryFactRecord[] } | null) => {
        if (!active || !data) return;
        setFacts(Array.isArray(data.facts) ? data.facts : []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      active = false;
    };
  }, []);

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
      <h2 className="text-label font-semibold text-ink-secondary">{copy.heading}</h2>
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
