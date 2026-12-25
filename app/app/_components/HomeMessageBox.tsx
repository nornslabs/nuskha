"use client";

import { useState } from "react";
import { MessageBox } from "@/components/design/MessageBox";
import { TEXT } from "@/lib/text";
import { askByVoice, navigate, stoppedOffline } from "../_nav/navigation";
import { sendQuestion } from "../_store/conversation";
import { draftOf } from "../_store/draft";
import { useApp } from "./app-context";
import { fromReal, type Shown } from "./medicines/shown";
import { answerFor } from "./medicines/reply";
import { useTypeHere } from "./type-instead";

/** Nothing to ask about yet, so it says what to do first (R3.11). */
function BeforePrescription({ onAdd, asked }: { onAdd: () => void; asked: boolean }) {
  const [tried, setTried] = useState(asked);
  const tell = () => setTried(true);

  function send() {
    if (stoppedOffline()) return false;
    tell();
  }

  return (
    <>
      <p role="status" className="px-2 text-label">{tried && TEXT.chat.addFirst}</p>
      <div className="mt-1">
        <MessageBox {...draftOf("home")} onSend={send} onMic={tell} onAdd={onAdd} />
      </div>
    </>
  );
}

/** A prescription has been read and Back led here: a question is answered from it. */
function AboutPrescription({ shown }: { shown: Shown }) {
  function send(text: string) {
    if (stoppedOffline()) return false;
    const answer = () => answerFor(shown, text);
    void sendQuestion({ key: shown.conversation, seed: [], text, language: shown.language, answer });
    navigate("answers");
  }
  const open = () => navigate("medicines");
  const box = useTypeHere();

  return (
    <div ref={box}>
      <MessageBox {...draftOf(shown.conversation)} onSend={send} onMic={askByVoice} onAdd={open} />
    </div>
  );
}

export function HomeMessageBox({ onAdd }: { onAdd: () => void }) {
  const { entry, flow } = useApp();
  const { scan, explanation } = flow;
  const asked = entry.data.variant === "ask-first";

  if (scan && explanation && !asked) {
    return <AboutPrescription shown={fromReal(scan, explanation)} />;
  }
  return <BeforePrescription onAdd={onAdd} asked={asked} />;
}
