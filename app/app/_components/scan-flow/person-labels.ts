// Who each prescription is for: told to the server when chosen, or once it can be reached (R12.45).
import { createAccountOutbox } from "@/lib/saved/account-outbox";
import * as api from "../scan-api";

/** Prescription ids, and who each is for. */
export type Labels = ReadonlyMap<string, string>;

/** A typed name is sent once typing pauses, not at every letter. */
const TYPING_PAUSE_MS = 600;

const outbox = createAccountOutbox<api.ChosenPerson>("person-labels", api.savePerson);

// This visit's choices. A server list asked for before one was made does not know of it.
const chosen = new Map<string, api.ChosenPerson>();
let typingTimer: number | undefined;

const peopleOf = (choices: Iterable<[string, api.ChosenPerson]>): Labels =>
  new Map([...choices].map(([id, { person }]) => [id, person]));

export function labelPrescription(account: string | null, id: string, person: string, typing: boolean): void {
  const choice = { person, chosenAt: Date.now() };
  chosen.set(id, choice);
  if (!account) return;
  const saved = outbox.put(account, id, choice);
  window.clearTimeout(typingTimer);
  if (typing) {
    typingTimer = window.setTimeout(() => {
      void saved.then(() => outbox.flush(account));
    }, TYPING_PAUSE_MS);
  } else {
    void saved.then(() => outbox.flush(account));
  }
}

/** Those still failing stay queued for the next reconnect. */
export const flushLabels = (account: string | null): Promise<void> => outbox.flush(account);

export const waitingLabels = async (account: string | null): Promise<Labels> => peopleOf(await outbox.entries(account));

export const chosenPerson = (id: string): string | undefined => chosen.get(id)?.person;

/** This visit's choices made at `time` or after it. For the older ones, the server's list speaks. */
export const labelsChosenSince = (time: number): Labels =>
  peopleOf([...chosen].filter(([, { chosenAt }]) => chosenAt >= time));

/** For a deleted prescription, or for all of the account's. */
export function forgetLabels(account: string | null, id?: string): void {
  if (id === undefined) chosen.clear();
  else chosen.delete(id);
  if (account) void outbox.drop(account, id);
}
