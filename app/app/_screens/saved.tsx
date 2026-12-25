"use client";

import { useId, useState } from "react";
import { Button } from "@/components/design/Button";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { IconButton } from "@/components/design/IconButton";
import { CAMERA, LOCK, SLIDERS, TRASH } from "@/components/design/icons";
import type { SavedPrescription } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { useApp } from "../_components/app-context";
import { BackHeader } from "../_components/BackHeader";
import { DeleteConfirm } from "../_components/DeleteConfirm";
import { forgetPrescription } from "../_components/forget-prescription";
import { toListItem } from "../_components/saved/from-device";
import { groupSaved } from "../_components/saved/group";
import { CompareSaved } from "../_components/saved/CompareSaved";
import { savedName, SavedRow, savedSummary } from "../_components/saved/SavedRow";
import { goToStart, navigate, useSheet } from "../_nav/navigation";
import { savedSample } from "../_sample/prescriptions";

const words = TEXT.saved;

type GroupProps = {
  group: ReturnType<typeof groupSaved>[number];
  onOpen: (prescription: SavedPrescription) => void;
  onDelete: (prescription: SavedPrescription) => void;
};

function Group({ group, onOpen, onDelete }: GroupProps) {
  const titleId = useId();

  return (
    <section className="flex flex-col gap-2">
      <h2 id={titleId} className="text-label">{group.title}</h2>
      <ul aria-labelledby={titleId} className="flex flex-col gap-2">
        {group.items.map((item) => (
          <li key={item.prescription.id} className="flex items-center rounded-3xl border border-hairline bg-card">
            <SavedRow item={item} onOpen={() => onOpen(item.prescription)} />
            <IconButton
              variant="text"
              className="mr-1"
              label={words.deleteOne(savedName(item.prescription.person), item.when)}
              onClick={() => onDelete(item.prescription)}
            >
              <Icon d={TRASH} />
            </IconButton>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Actions() {
  const { flow } = useApp();

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    <footer className="flex flex-col gap-2 px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
      <Button onClick={startOver}>
        <Icon d={CAMERA} />
        {TEXT.header.newPrescription}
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

/** The phone's own list. A test-menu state shows a sample one instead, which deleting only hides. */
function useSavedList(now: Date) {
  const { entry, flow } = useApp();
  const sample = entry.data.saved ?? (entry.data.test ? savedSample(now) : null);
  const [hidden, setHidden] = useState<readonly string[]>([]);
  const list = sample ? sample.filter(({ id }) => !hidden.includes(id)) : flow.savedItems.map(toListItem);

  function open(prescription: SavedPrescription) {
    if (sample) return navigate("medicines", { prescription });
    const item = flow.savedItems.find(({ id }) => id === prescription.id);
    if (!item) return;
    flow.openSaved(item);
    navigate("medicines", { test: undefined, saved: undefined, prescription: undefined });
  }

  function remove({ id }: SavedPrescription) {
    const item = flow.savedItems.find((saved) => saved.id === id);
    if (sample) setHidden((ids) => [...ids, id]);
    else if (item) void flow.deleteSaved(item);
    forgetPrescription(id);
  }

  return { list, open, remove };
}

export default function Saved() {
  const { entry } = useApp();
  // Screens are drawn only on the phone, so this is the patient's own clock.
  const [now] = useState(() => new Date());
  const { list, open, remove } = useSavedList(now);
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
            onDelete={({ id }) => sheet.show({ deleting: id })}
          />
        ))}
        <CompareSaved list={list} />
        {/* The list lives only here (R7.5). */}
        <p className="text-label text-ink-secondary">{words.deviceOnly}</p>
      </main>
      <Actions />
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
