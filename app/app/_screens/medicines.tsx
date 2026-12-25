"use client";

import { useApp } from "../_components/app-context";
import { MedicinesView } from "../_components/medicines/MedicinesView";
import { PrescriptionScreen, type BodyProps } from "../_components/medicines/PrescriptionScreen";
import { navigate } from "../_nav/navigation";

// Send to family (#50) opens its sheet from here.
const notYet = () => {};

function Body({ shown, chat, startOver }: BodyProps) {
  const { entry } = useApp();

  return (
    <MedicinesView shown={shown} chat={chat} variant={entry.data.variant} onRetake={startOver} onSend={notYet} />
  );
}

const toAnswers = () => navigate("answers");

export default function Medicines() {
  return <PrescriptionScreen Body={Body} onAsk={toAnswers} />;
}
