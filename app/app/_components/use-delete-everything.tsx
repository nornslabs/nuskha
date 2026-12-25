import { TEXT } from "@/lib/text";
import { replaceScreen, useSheet } from "../_nav/navigation";
import { forgetConversations } from "../_store/conversation";
import { deleteAllSaved } from "../_store/deleted";
import { useApp } from "./app-context";
import { DeleteConfirm } from "./DeleteConfirm";

const words = TEXT.saved;

/**
 * "Delete everything": `ask()` shows the confirm step, which the screen draws as
 * `confirm`. Settings stay. The empty list then shows that it is done.
 */
export function useDeleteEverything() {
  const { flow } = useApp();
  const sheet = useSheet("delete");

  function deleteEverything() {
    flow.startOver();
    deleteAllSaved();
    forgetConversations();
    // In place of the sheet, so Back returns to where the patient asked.
    replaceScreen("saved");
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
