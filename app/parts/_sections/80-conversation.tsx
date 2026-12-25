"use client";

import { useState } from "react";
import { AudioRow } from "@/components/design/AudioRow";
import { Button } from "@/components/design/Button";
import { Message } from "@/components/design/Message";
import { MessageBox } from "@/components/design/MessageBox";
import { Section } from "../_components/Section";

// Sample values only, never real prescription data.
const ANSWER = "Yes. One tablet every morning, before food.";
const TYPED = "How many days?";
const REPLAY = "Show the answer again";

function Messages() {
  const [shown, setShown] = useState(0);

  return (
    <Section title="Messages">
      <div data-testid="message-patient">
        <Message from="patient" text="Is Pantoprazole before food?" />
      </div>
      <div data-testid="message-nuskha">
        <Message from="nuskha" text="30 days." />
      </div>
      <div data-testid="message-appear">
        <Message key={shown} from="nuskha" text={ANSWER} appear />
      </div>
      <Button variant="white" className="self-start" onClick={() => setShown(shown + 1)}>
        {REPLAY}
      </Button>
    </Section>
  );
}

function PlayableRow({ startsPlaying = false }: { startsPlaying?: boolean }) {
  const [playing, setPlaying] = useState(startsPlaying);

  return <AudioRow playing={playing} onToggle={() => setPlaying(!playing)} originalLine="1-0-0 BF x 15 d" />;
}

function Audio() {
  return (
    <Section title="Audio row">
      <div data-testid="audio-row">
        <PlayableRow />
      </div>
      <div data-testid="audio-row-playing">
        <PlayableRow startsPlaying />
      </div>
    </Section>
  );
}

function Box() {
  const [log, setLog] = useState("Nothing yet");
  const actions = {
    onSend: (message: string) => setLog(`Sent: ${message}`),
    onAdd: () => setLog("Add"),
    onMic: () => setLog("Speak"),
  };

  return (
    <Section title="Message box">
      <div data-testid="message-box">
        <MessageBox {...actions} />
      </div>
      <p data-testid="message-box-log" className="text-label text-ink-secondary wrap-anywhere">
        {log}
      </p>
      <div data-testid="message-box-typed">
        <MessageBox {...actions} initialText={TYPED} />
      </div>
    </Section>
  );
}

export default function Conversation() {
  return (
    <>
      <Messages />
      <Audio />
      <Box />
    </>
  );
}
