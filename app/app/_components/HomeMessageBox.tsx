"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { MessageBox } from "@/components/design/MessageBox";
import { TEXT } from "@/lib/text";
import { navigate } from "../_nav/navigation";
import { sendQuestion } from "../_store/conversation";
import { useApp } from "./app-context";
import { FILE_TYPES } from "./HomeScreen";
import { fromReal, type Shown } from "./medicines/shown";
import { answerFor } from "./medicines/reply";

/** Nothing to ask about yet, so it says what to do first (R3.11). */
function BeforePrescription({ onFile, asked }: { onFile: (file: File) => void; asked: boolean }) {
  const [tried, setTried] = useState(asked);
  const files = useRef<HTMLInputElement>(null);
  const tell = () => setTried(true);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) onFile(file);
  }

  return (
    <>
      <p role="status" className="px-2 text-label">{tried && TEXT.chat.addFirst}</p>
      <div className="mt-1">
        <MessageBox onSend={tell} onMic={tell} onAdd={() => files.current?.click()} />
      </div>
      <input ref={files} type="file" accept={FILE_TYPES} onChange={pick} hidden />
    </>
  );
}

/** A prescription has been read and Back led here: a question is answered from it. */
function AboutPrescription({ shown }: { shown: Shown }) {
  function send(text: string) {
    const answer = () => answerFor(shown, text);
    void sendQuestion({ key: shown.conversation, seed: [], text, language: shown.language, answer });
    navigate("answers");
  }
  const open = () => navigate("medicines");

  return <MessageBox onSend={send} onMic={open} onAdd={open} />;
}

export function HomeMessageBox({ onFile }: { onFile: (file: File) => void }) {
  const { entry, flow } = useApp();
  const { scan, explanation } = flow;
  const asked = entry.data.variant === "ask-first";

  if (scan && explanation && !asked) {
    return <AboutPrescription shown={fromReal(scan, explanation)} />;
  }
  return <BeforePrescription onFile={onFile} asked={asked} />;
}
