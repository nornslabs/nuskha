"use client";

// The side menu of the tablet and large layouts (R8.2). A phone does not have it.
import { useId, useState } from "react";
import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { ADD, CLOCK, LOCK, PENCIL, SLIDERS, TRASH } from "@/components/design/icons";
import type { SavedPrescription } from "@/lib/records";
import { classNames } from "@/lib/design/class-names";
import { goToStart, navigate } from "../_nav/navigation";
import type { ScreenId } from "../_nav/screens";
import { useApp } from "./app-context";
import { DeleteConfirm } from "./DeleteConfirm";
import { RenamePrescriptionSheet } from "./saved/RenamePrescriptionSheet";
import { savedName } from "./saved/SavedRow";
import { useSavedList } from "./saved/use-saved-list";
import { useText } from "./use-text";

/** The screens about one prescription. On any other, none is marked. */
const ABOUT_ONE: readonly ScreenId[] = ["medicines", "answers", "voice"];

const ITEM = "flex w-full cursor-pointer items-center gap-3 rounded-2xl p-2 text-left aria-[current=page]:bg-card";

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function SavedPrescriptions() {
  const { entry, flow } = useApp();
  const t = useText();
  const [now] = useState(() => new Date());
  const { list, open, remove } = useSavedList(now);
  const [confirmDelete, setConfirmDelete] = useState<SavedPrescription | null>(null);
  const [renaming, setRenaming] = useState<SavedPrescription | null>(null);
  const titleId = useId();
  const shownId = ABOUT_ONE.includes(entry.screen) ? (entry.data.prescription?.id ?? flow.scan?.id) : undefined;
  const newestFirst = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    // Only the list scrolls, so what is under it stays in reach.
    <div className="flex min-h-24 flex-1 flex-col gap-1 overflow-y-auto p-1">
      <h2 id={titleId} className="px-2 text-label text-ink-secondary">{t.saved.title}</h2>
      {list.length === 0 && <p className="px-2 text-label text-ink-secondary">{t.saved.none}</p>}
      <ul aria-labelledby={titleId} className="flex flex-col gap-0.5">
        {newestFirst.map((prescription, idx) => {
          const number = newestFirst.length - idx;
          const baseName = savedName(prescription.person);
          const name = `${baseName} ${number}`;
          const when = formatShortDate(prescription.createdAt);
          const meta = [t.medicines.count(prescription.medicines.length), when].filter(Boolean).join(" · ");
          return (
            <li key={prescription.id} className="group flex items-center gap-1">
              <button
                type="button"
                className={ITEM}
                aria-current={prescription.id === shownId ? "page" : undefined}
                onClick={() => open(prescription)}
              >
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tint text-label text-coral-text">
                  {number}
                </span>
                <span className="min-w-0 wrap-break-word">
                  <span className="block text-medicine">{name}</span>
                  <span className="block text-label text-ink-secondary">
                    {meta}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={t.saved.renameOne(name)}
                onClick={() => setRenaming(prescription)}
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-card hover:text-ink"
              >
                <Icon d={PENCIL} />
              </button>
              <button
                type="button"
                aria-label={`${t.saved.delete} ${name}`}
                onClick={() => setConfirmDelete(prescription)}
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-secondary hover:bg-card hover:text-ink"
              >
                <Icon d={TRASH} />
              </button>
            </li>
          );
        })}
      </ul>
      <RenamePrescriptionSheet
        open={renaming !== null}
        initialName={renaming?.person ?? ""}
        onClose={() => setRenaming(null)}
        onSave={(nextName) => {
          if (renaming) flow.renameSaved(renaming.id, nextName, false);
        }}
      />
      <DeleteConfirm
        open={confirmDelete !== null}
        title={t.saved.deleteOneTitle}
        sentence={
          confirmDelete
            ? t.saved.deleteOneHint(savedName(confirmDelete.person), t.medicines.count(confirmDelete.medicines.length))
            : ""
        }
        keep={t.saved.keepOne}
        onKeep={() => setConfirmDelete(null)}
        onDelete={() => {
          if (confirmDelete) remove(confirmDelete);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}

export function SideMenu() {
  const { entry, flow } = useApp();
  const t = useText();
  const pages = [
    { screen: "care", icon: CLOCK, label: t.care.title },
    { screen: "settings", icon: SLIDERS, label: t.settings.title },
    { screen: "privacy", icon: LOCK, label: t.settings.privacy },
  ] as const;

  function startOver() {
    flow.startOver();
    goToStart();
  }

  return (
    // 236 wide on a tablet, 272 from 1100.
    <div className="sticky top-0 flex h-dvh w-59 shrink-0 flex-col gap-3 overflow-y-auto border-r border-hairline bg-card/50 px-2.5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] large:w-68">
      <p className="px-2 text-section">{t.appName}</p>
      <nav aria-label={t.header.menu} className="flex min-h-0 flex-1 flex-col gap-3">
        <Button className="mx-1 px-3!" onClick={startOver}>
          <Icon d={ADD} />
          {t.header.newPrescription}
        </Button>
        <SavedPrescriptions />
        <div className="flex flex-col gap-0.5 px-1">
          {pages.map(({ screen, icon, label }) => (
            <button
              key={screen}
              type="button"
              className={classNames(ITEM, "min-h-11 text-medicine")}
              aria-current={entry.screen === screen ? "page" : undefined}
              onClick={() => entry.screen !== screen && navigate(screen)}
            >
              <Icon d={icon} />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
