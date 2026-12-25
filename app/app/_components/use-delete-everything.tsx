import { TEXT } from "@/lib/text";
import { replaceScreen, useSheet } from "../_nav/navigation";
import { forgetConversations } from "../_store/conversation";
import { useApp } from "./app-context";
import { DeleteConfirm } from "./DeleteConfirm";
import { forgetFamilyAudio } from "./share/use-family-share";

const words = TEXT.saved;

/**
 * "Delete everything": `ask()` shows the confirm step, which the screen draws as
 * `confirm`. Settings stay. The empty list then shows that it is done.
 */
export function useDeleteEverything() {
  const { flow } = useApp();
  const sheet = useSheet("delete");

  function deleteEverything() {
    void flow.deleteAllSaved();
    forgetConversations();
    forgetFamilyAudio();
    // In place of the sheet, so Back returns to where the patient asked. The list
    // shown is the real one, now empty, even from a test-menu screen.
    replaceScreen("saved", { test: undefined, saved: undefined, prescription: undefined });
  }

  const confirm = (
    <DeleteConfirm
      open={sheet.open}
      title={words.deleteAllTitle}
      sentence={words.deleteAllHint}
      keep={words.keepAll}
      onKeep={sheet.close}
      onDelete={deleteEverything}
    />
  );

  return { ask: () => sheet.show(), confirm };
}
