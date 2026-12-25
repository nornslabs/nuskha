import { detailsToConfirm } from "@/lib/design/medicine-lines";
import { TEXT } from "@/lib/text";
import type { SavedItem } from "./group";

/** Who it is for, or a plain word when nobody was chosen. */
export const savedName = (person: string | null) => person ?? TEXT.saved.unnamed;

/** "3 medicines, 1 to confirm" */
export function savedSummary({ medicines }: SavedItem["prescription"]) {
  const unsure = medicines.reduce((total, medicine) => total + detailsToConfirm(medicine), 0);
  const count = TEXT.medicines.count(medicines.length);
  return unsure ? `${count}, ${TEXT.saved.toConfirm(unsure)}` : count;
}

/** "M" for Mom, but "Me" in full. */
export const savedInitial = (name: string) => (name === "Me" ? name : name.charAt(0));

/** One saved prescription. Pressing it opens its medicines. */
export function SavedRow({ item, onOpen }: { item: SavedItem; onOpen: () => void }) {
  const name = savedName(item.prescription.person);

  return (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 p-3 text-left">
      <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-medicine text-coral-text">
        {savedInitial(name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
        <span className="min-w-0">
          <span className="block text-medicine">{name}</span>
          <span className="block text-label text-ink-secondary">{savedSummary(item.prescription)}</span>
        </span>
        <span className="text-label text-ink-secondary">{item.when}</span>
      </span>
    </button>
  );
}
