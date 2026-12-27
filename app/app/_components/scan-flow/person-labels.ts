// Who each prescription is for: told to the server when chosen, or once it can be reached (R12.45).
import { createOutbox } from "@/lib/saved/outbox";
import * as api from "../scan-api";

/** Prescription ids, and who each is for. */
export type Labels = ReadonlyMap<string, string>;

/** A typed name is sent once typing pauses, not at every letter. */
const TYPING_PAUSE_MS = 600;

const outbox = createOutbox("person-labels", api.savePerson);

// This visit's choices. A server list asked for before one was made does not know of it.
const chosen = new Map<string, { person: string; at: number }>();
let typingTimer: number | undefined;

export function labelPrescription(id: string, person: string, typing: boolean): void {
  chosen.set(id, { person, at: Date.now() });
  void outbox.put(id, person);
  window.clearTimeout(typingTimer);
  if (typing) typingTimer = window.setTimeout(() => void outbox.flush(), TYPING_PAUSE_MS);
  else void outbox.flush();
}

/** Those still failing stay queued for the next reconnect. */
export const flushLabels = () => outbox.flush();

export const waitingLabels = async (): Promise<Labels> => new Map(await outbox.entries());

export const chosenPerson = (id: string): string | undefined => chosen.get(id)?.person;

/** The choices made at `time` or after it. Older ones are dropped, as the server's list now speaks for them. */
export function labelsNewerThan(time: number): Labels {
  for (const [id, { at }] of [...chosen]) if (at < time) chosen.delete(id);
  return new Map([...chosen].map(([id, { person }]) => [id, person]));
}

/** For a deleted prescription, or for all of them. */
export function forgetLabels(id?: string): void {
  if (id === undefined) chosen.clear();
  else chosen.delete(id);
  void outbox.drop(id);
}
