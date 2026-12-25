"use client";

import { MessageBox } from "@/components/design/MessageBox";

// Asking belongs to Phase 3 (#4); until then the controls do nothing.
const notYet = () => {};

export function HomeMessageBox() {
  return <MessageBox onSend={notYet} onAdd={notYet} onMic={notYet} />;
}
