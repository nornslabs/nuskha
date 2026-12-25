"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/design/Button";
import { SegmentedSwitch } from "@/components/design/SegmentedSwitch";
import { Sheet } from "@/components/design/Sheet";
import { languageSchema, type Language, type Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { ANSWER_MODES, saveAnswerMode, useAnswerMode, type AnswerMode } from "../../_store/answer-mode";
import type { Scan } from "../scan-api";
import { usePhotoPickers } from "../use-photo-pickers";
import { GoogleCalendarTool } from "./NextDoseCard";
import { PharmacistPrintout } from "./PharmacistPrintout";
import { StripCheckButton } from "./StripCheckButton";

type ToolsSheetProps = {
  open: boolean;
  onClose: () => void;
  scan: Scan | null;
  medicines: readonly Medicine[];
  person: string | null;
  language: Language;
  onLanguageChange: (language: Language) => void;
};

export function ToolsSheet({
  open,
  onClose,
  scan,
  medicines,
  person,
  language,
  onLanguageChange,
}: ToolsSheetProps) {
  const [callingEnabled, setCallingEnabled] = useState(false);
  const [callNote, setCallNote] = useState<string | null>(null);
  const answerMode = useAnswerMode();
  const pickers = usePhotoPickers();

  useEffect(() => {
    if (!scan) return;
    let active = true;
    void fetch(`/api/scan/${scan.id}/call`, {
      headers: { "x-prescription-secret": scan.secret },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { callingEnabled?: boolean } | null) => {
        if (active && data?.callingEnabled) setCallingEnabled(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [scan]);

  async function triggerCall() {
    if (!scan) return;
    setCallNote(TEXT.medicines.call.calling);
    try {
      const res = await fetch(`/api/scan/${scan.id}/call`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-prescription-secret": scan.secret,
        },
        body: JSON.stringify({ kind: "patient" }),
      });
      const data = (await res.json().catch(() => null)) as { disabled?: boolean } | null;
      if (data?.disabled) {
        setCallingEnabled(false);
        setCallNote(null);
        return;
      }
      if (!res.ok) {
        setCallNote(TEXT.medicines.call.failed);
        return;
      }
      setCallNote(TEXT.medicines.call.placed);
    } catch {
      setCallNote(TEXT.medicines.call.failed);
    }
  }

  return (
    <>
      {pickers.inputs}
      <Sheet open={open} onClose={onClose} title={TEXT.medicines.tools}>
        <div className="flex flex-col gap-4">
        <Button
          variant="white"
          className="min-h-12 w-full border border-line"
          onClick={() => {
            onClose();
            pickers.upload();
          }}
        >
          {TEXT.medicines.uploadAnother}
        </Button>

        <GoogleCalendarTool medicines={medicines} scan={scan} />

        {callingEnabled && (
          <div className="flex flex-col gap-2">
            <Button variant="white" className="min-h-12 w-full border border-line" onClick={() => void triggerCall()}>
              {TEXT.medicines.call.button}
            </Button>
            {callNote && <p role="status" className="text-label text-ink-secondary">{callNote}</p>}
          </div>
        )}

        <StripCheckButton scan={scan} />
        <PharmacistPrintout medicines={medicines} person={person} />

        <div className="flex flex-col gap-2 border-t border-hairline pt-3">
          <p className="text-label text-ink-secondary">{TEXT.medicines.answerMode}</p>
          <SegmentedSwitch<AnswerMode>
            label={TEXT.medicines.answerMode}
            value={answerMode}
            onChange={saveAnswerMode}
            options={ANSWER_MODES.map((mode) => ({
              value: mode,
              label: mode === "voice" ? TEXT.settings.answerModes.voice : TEXT.settings.answerModes.text,
            }))}
          />
        </div>

        <div className="flex flex-col gap-2 border-t border-hairline pt-3">
          <p className="text-label text-ink-secondary">{TEXT.medicines.languageLabel}</p>
          <div className="flex flex-wrap gap-2">
            {languageSchema.options.map((code) => (
              <Button
                key={code}
                variant={code === language ? "black" : "white"}
                className="min-h-12 px-4"
                onClick={() => {
                  onLanguageChange(code);
                  onClose();
                }}
              >
                {TEXT.language.englishNames[code]}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
    </>
  );
}
