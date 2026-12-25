"use client";

import { Sheet } from "@/components/design/Sheet";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { MedicinesView } from "../_components/medicines/MedicinesView";
import { PrescriptionScreen, type BodyProps } from "../_components/medicines/PrescriptionScreen";
import { SendToFamilyPanel } from "../_components/SendToFamilyPanel";
import { useFamilyShare } from "../_components/share/use-family-share";
import { navigate, useSheet } from "../_nav/navigation";

function Body({ shown, chat, startOver }: BodyProps) {
  const { entry, flow } = useApp();
  const sheet = useSheet("share");
  // Held here, not in the sheet, so the audio is built before it is asked for (R7.9).
  const share = useFamilyShare(shown.medicines.length ? shown.scan : null, flow.renameSaved);

  return (
    <>
      <MedicinesView
        shown={shown}
        chat={chat}
        variant={entry.data.variant}
        onRetake={startOver}
        // A sample has nothing to send; its sheet comes with #50.
        onSend={() => shown.scan && sheet.show()}
      />
      <Sheet open={sheet.open && shown.scan !== null} onClose={sheet.close} title={TEXT.share.title}>
        <SendToFamilyPanel share={share} />
      </Sheet>
    </>
  );
}

const toAnswers = () => navigate("answers");

export default function Medicines() {
  return <PrescriptionScreen Body={Body} onAsk={toAnswers} />;
}
