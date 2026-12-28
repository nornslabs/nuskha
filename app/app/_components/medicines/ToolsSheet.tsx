"use client";

import { useEffect } from "react";
import { Button } from "@/components/design/Button";
import { SegmentedSwitch } from "@/components/design/SegmentedSwitch";
import { Sheet } from "@/components/design/Sheet";
import { languageSchema, type Language, type Medicine } from "@/lib/records";
import type { StripCheckResult } from "@/lib/strip-check/workflow";
import { ANSWER_MODES, saveAnswerMode, useAnswerMode, type AnswerMode } from "../../_store/answer-mode";
import { sendStripCheck } from "../../_store/conversation";
import { useApp } from "../app-context";
import type { Scan } from "../scan-api";
import { useText } from "../use-text";
import { prefetchReminders, ReminderControl } from "./ReminderControl";
import { StripCheckButton } from "./StripCheckButton";

function wavBlob(base64: string): Blob {
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: "audio/wav" });
}

/** Compact client-only thumbnail for sessionStorage so strip photos survive refresh and stay in conversations (P1: never sent to DB). */
function createThumbnailDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 480;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(src);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(src);
      resolve(null);
    };
    img.src = src;
  });
}

type ToolsSheetProps = {
  open: boolean;
  onClose: () => void;
  scan: Scan | null;
  conversationKey: string;
  medicines: readonly Medicine[];
  person: string | null;
  safetyLine: string;
  language: Language;
  onLanguageChange: (language: Language) => void;
};

export function ToolsSheet({
  open,
  onClose,
  scan,
  conversationKey,
  medicines,
  person,
  safetyLine,
  language,
  onLanguageChange,
}: ToolsSheetProps) {
  const { flow } = useApp();
  const answerMode = useAnswerMode();
  const t = useText();
  const translating = flow.translatingTo !== null;

  useEffect(() => {
    if (scan?.id) void prefetchReminders(scan);
  }, [scan]);

  return (
    <Sheet open={open} onClose={onClose} title={t.medicines.tools}>
      <div className="flex flex-col gap-4">
        <ReminderControl scan={scan} />

        <StripCheckButton
          scan={scan}
          onCheck={(file, imageUrl) => {
            if (!scan) return;
            const copy = t.medicines.stripCheck;
            void sendStripCheck({
              key: conversationKey,
              language,
              questionText: copy.question,
              imageUrl,
              thumbnail: createThumbnailDataUrl(file),
              imageAlt: copy.photoAlt,
              check: async () => {
                const formData = new FormData();
                formData.append("photo", file);
                const res = await fetch(`/api/scan/${scan.id}/strip-check`, {
                  method: "POST",
                  headers: { "x-prescription-secret": scan.secret },
                  body: formData,
                });
                if (!res.ok) throw new Error("strip_check_failed");
                const data = (await res.json()) as StripCheckResult;
                const badge =
                  data.status === "matched"
                    ? { text: copy.matched(data.matchedMedicine ?? ""), tone: "neutral" as const }
                    : data.status === "not_on_prescription"
                      ? { text: copy.notOnPrescription(data.detectedName ?? ""), tone: "warning" as const }
                      : { text: copy.unclear, tone: "warning" as const };
                return {
                  turnId: data.turnId,
                  text: data.message,
                  language,
                  sources: [],
                  grounded: data.status === "matched",
                  badge,
                  load: data.audioBase64 ? () => Promise.resolve(wavBlob(data.audioBase64!)) : null,
                };
              },
            });
            onClose();
          }}
        />

        <div className="border-t border-hairline pt-3">
          <SegmentedSwitch<AnswerMode>
            label={t.medicines.answerMode}
            value={answerMode}
            onChange={saveAnswerMode}
            options={ANSWER_MODES.map((mode) => ({
              value: mode,
              label: mode === "voice" ? t.settings.answerModes.voice : t.settings.answerModes.text,
            }))}
          />
        </div>

        <div className="flex flex-col gap-2 border-t border-hairline pt-3">
          <p className="text-label text-ink-secondary">{t.medicines.languageLabel}</p>
          <div className="flex flex-wrap gap-2">
            {languageSchema.options.map((code) => (
              <Button
                key={code}
                variant={code === language ? "black" : "white"}
                className="min-h-12 px-4"
                disabled={translating}
                onClick={() => onLanguageChange(code)}
              >
                {t.language.englishNames[code]}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
