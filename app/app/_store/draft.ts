// What is typed in a message box and not yet sent, by box. Kept while the app is
// open, so that leaving for the Offline screen does not lose it (R8.17); never
// saved to the phone.

let drafts: ReadonlyMap<string, string> = new Map();

export function keepDraft(key: string, text: string) {
  drafts = new Map(drafts).set(key, text);
}

/** Drops what was typed about one deleted prescription, or everything typed. */
export function forgetDrafts(key?: string) {
  drafts = new Map(key === undefined ? [] : [...drafts].filter(([other]) => other !== key));
}

/** For a MessageBox: what it starts with, and where its typing goes. */
export const draftOf = (key: string) => ({
  initialText: drafts.get(key) ?? "",
  onType: (text: string) => keepDraft(key, text),
});
