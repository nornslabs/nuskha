"use client";

import { Sheet } from "@/components/design/Sheet";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { MedicinesView } from "../_components/medicines/MedicinesView";
import { PrescriptionScreen, type BodyProps } from "../_components/medicines/PrescriptionScreen";
import { SendToFamily } from "../_components/share/SendToFamily";
import { useFamilyShare } from "../_components/share/use-family-share";
import { navigate, useSheet } from "../_nav/navigation";

function Body({ shown, chat, startOver }: BodyProps) {
  const { entry, flow } = useApp();
  const sheet = useSheet("share");
  // Held here, not in the sheet, so the audio is built before it is asked for (R7.9).
  const share = useFamilyShare(
    shown.medicines.length ? shown.scan : null,
    shown.person,
    sheet.open,
    flow.renameSaved,
  );

  return (
    <>
      <MedicinesView
        shown={shown}
        chat={chat}
        variant={entry.data.variant}
        onRetake={startOver}
        onSend={() => sheet.show()}
      />
      <Sheet open={sheet.open} onClose={sheet.close} title={TEXT.share.title}>
        <SendToFamily share={share} medicines={shown.medicines} language={shown.language} />
      </Sheet>
    </>
  );
}

const toAnswers = () => navigate("answers");

export default function Medicines() {
  return <PrescriptionScreen Body={Body} onAsk={toAnswers} />;
}
