// One spoken question: recorded as the screen opens, sent, and answered on Answers.
import { useEffect, useRef, useState } from "react";
import { TEXT } from "@/lib/text";
import { goBack, replaceScreen } from "../../_nav/navigation";
import type { ScreenId } from "../../_nav/screens";
import { SAMPLE_QUESTION } from "../../_sample/answer";
import { sendQuestion, useStoredConversation } from "../../_store/conversation";
import { transcribeRecording } from "../ask-api";
import { answerFor, sampleTurns } from "../medicines/reply";
import type { Shown } from "../medicines/shown";
import { useRecorder } from "../medicines/use-recorder";

export function useVoiceQuestion(shown: Shown, askedFrom: ScreenId | undefined) {
  const { scan, conversation: key, language } = shown;
  const seed = scan ? [] : sampleTurns(shown);
  // Listened to until Answers takes over, so that a quick answer is still spoken.
  useStoredConversation(key, seed);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const here = useRef(true);

  function ask(text: string, detectedLanguage = language) {
    void sendQuestion({ key, seed, text, language: detectedLanguage, answer: (onProgress) => answerFor(shown, text, detectedLanguage, onProgress) });
    if (askedFrom === "answers" || askedFrom === "medicines") goBack();
    else replaceScreen("medicines");
  }

  /** A sample asks its sample question: there is no server to hear it. */
  async function hear(recording: Blob) {
    if (!scan) return ask(SAMPLE_QUESTION);
    if (!recording.size) return setProblem(TEXT.voice.notHeard);
    setSending(true);
    const heard = await transcribeRecording(scan, recording);
    // Cancelled while it was being put into words.
    if (!here.current) return;
    setSending(false);
    if ("transcript" in heard) ask(heard.transcript, heard.detectedLanguage ?? language);
    else setProblem(heard.problem);
  }

  const { recording, level, toggle, stop } = useRecorder({
    onRecorded: (audio) => void hear(audio),
    onUnavailable: () => replaceScreen("mic-off"),
  });

  function record() {
    setProblem(null);
    void toggle();
  }

  const start = useRef(record);
  useEffect(() => {
    here.current = true;
    start.current();
    return () => {
      here.current = false;
    };
  }, []);

  return { recording, level, sending, problem, record, send: () => stop(false), cancel: goBack };
}
