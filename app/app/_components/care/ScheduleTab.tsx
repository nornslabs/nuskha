"use client";

import { useMemo, useState } from "react";
import { ChoiceChips } from "@/components/design/ChoiceChips";
import type { SavedPrescription } from "@/lib/records";
import { buildCombinedDoseTimeline } from "@/lib/schedule/timeline";
import { useText } from "../use-text";

type PersonKey = "all" | "mom" | "dad" | "me" | "other";

function personBucket(person: string | null | undefined): Exclude<PersonKey, "all"> {
  const lower = (person ?? "").trim().toLowerCase();
  if (lower === "mom" || lower === "mother") return "mom";
  if (lower === "dad" || lower === "father") return "dad";
  if (lower === "me" || lower === "self") return "me";
  return "other";
}

export function ScheduleTab({ list }: { list: readonly SavedPrescription[] }) {
  const t = useText();
  const words = t.care.schedule;
  const [selectedPerson, setSelectedPerson] = useState<PersonKey>("all");
  const [now] = useState(() => new Date());

  const personOptions = useMemo(
    () => [
      { value: "all" as const, label: t.care.people.all },
      { value: "mom" as const, label: t.care.people.mom },
      { value: "dad" as const, label: t.care.people.dad },
      { value: "me" as const, label: t.care.people.me },
      { value: "other" as const, label: t.care.people.other },
    ],
    [t.care.people],
  );

  const filtered = useMemo(() => {
    if (selectedPerson === "all") return list;
    return list.filter((rx) => personBucket(rx.person) === selectedPerson);
  }, [list, selectedPerson]);

  const timeline = useMemo(() => buildCombinedDoseTimeline(filtered, now), [filtered, now]);

  const personLabel = (person: string | null) => {
    if (!person) return null;
    const key = personBucket(person);
    return t.care.people[key] ?? person;
  };

  if (list.length === 0) {
    return (
      <section className="rounded-3xl border border-hairline bg-card p-6 text-center">
        <p className="text-section text-balance">{words.empty}</p>
        <p className="mt-2 text-body text-ink-secondary">{words.emptyHint}</p>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ChoiceChips
        label={words.heading}
        options={personOptions}
        value={selectedPerson}
        onChange={setSelectedPerson}
        stretch={false}
      />

      {timeline.nextDose && (
        <section className="rounded-3xl border border-hairline bg-tint p-4">
          <p className="text-label font-semibold text-coral-text">
            {[words.nextDose, timeline.nextDose.timeLabel].join(" · ")}
          </p>
          <p className="mt-1 text-medicine text-ink">
            {timeline.nextDose.items
              .map((item) => (item.strength ? `${item.medicineName} ${item.strength}` : item.medicineName))
              .join(", ")}
          </p>
        </section>
      )}

      {timeline.slots.length === 0 ? (
        <p className="rounded-3xl border border-hairline bg-card p-4 text-body text-ink-secondary">
          {words.noTimedMedicines}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {timeline.slots.map((slot) => (
            <section key={slot.time24} className="rounded-3xl border border-hairline bg-card p-4">
              <div className="flex items-baseline justify-between gap-2 border-b border-hairline pb-2">
                <h2 className="text-medicine font-semibold">{words.periods[slot.period]}</h2>
                <span className="text-label text-ink-secondary">{slot.timeLabel}</span>
              </div>
              <ul className="divide-y divide-hairline pt-1">
                {slot.items.map((item, idx) => (
                  <li key={`${item.prescriptionId}-${item.medicineName}-${idx}`} className="flex flex-col gap-0.5 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-body font-medium text-ink">
                        {item.medicineName}
                        {item.strength ? ` · ${item.strength}` : ""}
                      </span>
                      {personLabel(item.person) && (
                        <span className="rounded-full bg-tint px-2.5 py-0.5 text-label text-coral-text">
                          {personLabel(item.person)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-label text-ink-secondary">
                      {item.foodTiming === "Before food" && <span>{words.beforeFood}</span>}
                      {item.foodTiming === "After food" && <span>{words.afterFood}</span>}
                      {item.refillDate && <span>{words.refillBy(item.refillDate)}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {timeline.asNeeded.length > 0 && (
        <section className="rounded-3xl border border-hairline bg-card p-4">
          <h2 className="text-label font-semibold text-ink-secondary">{words.asNeeded}</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {timeline.asNeeded.map((item, idx) => (
              <li
                key={`${item.prescriptionId}-${item.name}-${idx}`}
                className="rounded-full border border-hairline bg-page px-3 py-1 text-label text-ink"
              >
                {item.name}
                {personLabel(item.person) ? ` · ${personLabel(item.person)}` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}

      {timeline.confirmFirst.length > 0 && (
        <section className="rounded-3xl border border-hairline bg-card p-4">
          <h2 className="text-label font-semibold text-coral-text">{words.confirmFirst}</h2>
          <p className="mt-1 text-label text-ink-secondary">{words.confirmFirstHint}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {timeline.confirmFirst.map((item, idx) => (
              <li
                key={`${item.prescriptionId}-${item.name}-${idx}`}
                className="rounded-full bg-tint px-3 py-1 text-label text-coral-text"
              >
                {item.name === "Unclear medicine" ? words.unclearMedicine : item.name}
                {personLabel(item.person) ? ` · ${personLabel(item.person)}` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
