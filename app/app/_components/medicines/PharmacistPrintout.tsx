"use client";

import { useState } from "react";
import { Button } from "@/components/design/Button";
import type { Medicine } from "@/lib/records";
import { courseEndDate } from "@/lib/schedule/refill";

export function PharmacistPrintout({
  medicines,
  createdAt,
  person,
}: {
  medicines: readonly Medicine[];
  createdAt?: string | null;
  person?: string | null;
}) {
  const [preview, setPreview] = useState(false);

  if (medicines.length === 0) return null;

  return (
    <section aria-label="Pharmacist printout" className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button variant="white" className="flex-1" onClick={() => window.print()}>
          Print for pharmacist
        </Button>
        <Button variant="text" onClick={() => setPreview((v) => !v)}>
          {preview ? "Hide card" : "Preview card"}
        </Button>
      </div>
      <div
        className={`${
          preview ? "block" : "hidden print:block"
        } rounded-3xl border border-line bg-card p-4 text-ink print:border-0 print:p-0`}
      >
        <h2 className="text-section">Pharmacist verification card</h2>
        {person && <p className="text-label mt-1 text-ink-secondary">Patient: {person}</p>}
        <table className="mt-3 w-full border-collapse text-left text-body">
          <thead>
            <tr className="border-b border-hairline text-label text-ink-secondary">
              <th className="py-2 pr-3">Medicine (plain English)</th>
              <th className="py-2">Original paper line</th>
            </tr>
          </thead>
          <tbody>
            {medicines.map((medicine, index) => {
              const refill = courseEndDate(createdAt, medicine.days);
              return (
                <tr key={index} className="border-b border-hairline align-top">
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold">
                      {medicine.name.value ?? "Name unclear"}
                      {medicine.strength.value ? ` ${medicine.strength.value}` : ""}
                    </p>
                    <p className="text-label text-ink-secondary">
                      {medicine.spokenSentence ||
                        [medicine.frequency.value, medicine.foodTiming.value].filter(Boolean).join(" · ") ||
                        "Confirm dose with pharmacist"}
                    </p>
                    {refill && <p className="text-label mt-1">{refill.message}</p>}
                  </td>
                  <td className="py-2.5 font-paper text-paper text-ink-secondary">
                    {medicine.originalLine.value ?? "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="text-label mt-3 text-ink-secondary">
          Plain-English summary for pharmacist verification against the original prescription.
        </p>
      </div>
    </section>
  );
}
