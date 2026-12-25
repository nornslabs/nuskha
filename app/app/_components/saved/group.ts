// When each saved prescription was saved, in the words of the list.
import type { SavedPrescription } from "@/lib/records";
import { TEXT } from "@/lib/text";

export type SavedItem = { prescription: SavedPrescription; when: string };

const TIME = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const OLD_DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function dayBefore(date: Date) {
  const before = new Date(date);
  before.setDate(before.getDate() - 1);
  return before;
}

function when(created: Date, now: Date) {
  if (created.toDateString() === now.toDateString()) return TIME.format(created);
  if (created.toDateString() === dayBefore(now).toDateString()) return TEXT.saved.yesterday;
  return (created.getFullYear() === now.getFullYear() ? DATE : OLD_DATE).format(created);
}

/** Newest first, today's apart from the rest. A group with nothing in it is left out. */
export function groupSaved(saved: readonly SavedPrescription[], now: Date) {
  const newestFirst = [...saved].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const items = newestFirst.map((prescription) => {
    const created = new Date(prescription.createdAt);
    return { prescription, when: when(created, now), today: created.toDateString() === now.toDateString() };
  });
  return [
    { title: TEXT.saved.today, items: items.filter((item) => item.today) },
    { title: TEXT.saved.earlier, items: items.filter((item) => !item.today) },
  ].filter((group) => group.items.length > 0);
}
