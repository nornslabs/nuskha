"use client";

import { ChatTurns } from "../_components/medicines/ChatTurns";
import { PrescriptionScreen, type BodyProps } from "../_components/medicines/PrescriptionScreen";

function Body({ chat }: BodyProps) {
  return (
    <main className="flex flex-1 flex-col px-5 pt-2 pb-4">
      <ChatTurns chat={chat} followOnOpen />
    </main>
  );
}

export default function Answers() {
  return <PrescriptionScreen Body={Body} />;
}
