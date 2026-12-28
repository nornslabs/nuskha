"use client";

import { useId, useState } from "react";
import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { IconButton } from "@/components/design/IconButton";
import { CAMERA, CLOCK, LOCK, PENCIL, SLIDERS, TRASH } from "@/components/design/icons";
import type { SavedPrescription } from "@/lib/records";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { DeleteConfirm } from "../_components/DeleteConfirm";
import { flushDeleteEverything } from "../_components/scan-flow/delete-everything";
import { groupSaved } from "../_components/saved/group";
import { CompareSaved } from "../_components/saved/CompareSaved";
import { RenamePrescriptionSheet } from "../_components/saved/RenamePrescriptionSheet";
import { savedName, SavedRow, savedSummary } from "../_components/saved/SavedRow";
import { useSavedList } from "../_components/saved/use-saved-list";
import { useText } from "../_components/use-text";
import { goToStart, navigate, useSheet } from "../_nav/navigation";

type GroupProps = {
  group: ReturnType<typeof groupSaved>[number];
  onOpen: (prescription: SavedPrescription) => void;
  onRename: (prescription: SavedPrescription) => void;
  onDelete: (prescription: SavedPrescription) => void;
};

function Group({ group, onOpen, onRename, onDelete }: GroupProps) {
  const titleId = useId();
  const words = useText().saved;

  return (
    <section className="flex flex-col gap-2">
      <h2 id={titleId} className="text-label">{group.title}</h2>
      <ul aria-labelledby={titleId} className="flex flex-col gap-2">
        {group.items.map((item) => {
          const name = savedName(item.prescription.person);
          return (
            <li key={item.prescription.id} className="flex items-center rounded-3xl border border-hairline bg-card">
              <SavedRow item={item} onOpen={() => onOpen(item.prescription)} />
              <IconButton
                variant="text"
                label={words.renameOne(name)}
                onClick={() => onRename(item.prescription)}
              >
                <Icon d={PENCIL} />
              </IconButton>
              <IconButton
                variant="text"
                className="mr-1"
                label={words.deleteOne(name, item.when)}
                onClick={() => onDelete(item.prescription)}
              >
                <Icon d={TRASH} />
              </IconButton>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** An empty list alone would say that everything is gone. */
function DeleteUnfinished() {
  const t = useText();
  const words = t.saved;
  return (
    <section role="status" className="flex flex-col gap-2 rounded-3xl border border-hairline bg-card p-4">
      <p className="text-medicine">{words.deleteUnfinished.title}</p>
      <p className="text-body text-ink-secondary">{words.deleteUnfinished.detail}</p>
      <Button variant="tint" onClick={() => void flushDeleteEverything()}>{t.errors.tryAgain}</Button>
    </section>
  );
}

function Actions() {
  const { flow } = useApp();
  const t = useText();
  const words = t.saved;

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    <footer className="flex flex-col gap-2 px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
      <Button onClick={startOver}>
        <Icon d={CAMERA} />
        {t.header.newPrescription}
      </Button>
      <Button variant="white" onClick={() => navigate("care")}>
        <Icon d={CLOCK} />
        {t.care.title}
      </Button>
      <div className="flex flex-wrap gap-2">
        <Button variant="white" className="flex-1" onClick={() => navigate("settings")}>
          <Icon d={SLIDERS} />
          {words.settings}
        </Button>
        <Button variant="white" className="flex-1" onClick={() => navigate("privacy")}>
          <Icon d={LOCK} />
          {words.privacy}
        </Button>
      </div>
    </footer>
  );
}

export default function Saved() {
  const { entry, flow } = useApp();
  const t = useText();
  const words = t.saved;
  // Screens are drawn only on the phone, so this is the patient's own clock.
  const [now] = useState(() => new Date());
  const { list, open, remove } = useSavedList(now);
  const [renaming, setRenaming] = useState<SavedPrescription | null>(null);
  const sheet = useSheet("delete");
  const deleting = list.find(({ id }) => id === entry.data.deleting);

  function confirmDelete() {
    if (deleting) remove(deleting);
    sheet.close();
  }

  return (
    <>
      <Haze size="strip" />
      <BackHeader />
      <main className="flex flex-1 flex-col gap-4 px-5 pt-2">
        <h1 className="animate-rise text-screen text-balance">{words.title}</h1>
        {flow.deleteUnfinished && !entry.data.test && <DeleteUnfinished />}
        {list.length === 0 && (
          <div className="flex flex-1 flex-col justify-center gap-2 text-center">
            <p className="text-section text-balance">{words.none}</p>
            <p className="text-ink-secondary">{words.noneHint}</p>
          </div>
        )}
        {groupSaved(list, now).map((group) => (
          <Group
            key={group.title}
            group={group}
            onOpen={open}
            onRename={setRenaming}
            onDelete={({ id }) => sheet.show({ deleting: id })}
          />
        ))}
        <CompareSaved list={list} />
        {/* R7.5. */}
        <p className="text-label text-ink-secondary">{words.kept}</p>
      </main>
      <Actions />
      <RenamePrescriptionSheet
        open={renaming !== null}
        initialName={renaming?.person ?? ""}
        onClose={() => setRenaming(null)}
        onSave={(nextName) => {
          if (renaming) flow.renameSaved(renaming.id, nextName, false);
        }}
      />
      <DeleteConfirm
        open={sheet.open && deleting !== undefined}
        title={words.deleteOneTitle}
        sentence={deleting ? words.deleteOneHint(savedName(deleting.person), savedSummary(deleting)) : ""}
        keep={words.keepOne}
        onKeep={sheet.close}
        onDelete={confirmDelete}
      />
    </>
  );
}
