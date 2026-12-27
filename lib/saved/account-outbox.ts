// An outbox for what must reach the server as the user who asked for it. One
// device can have several, one after another.
import { createOutbox } from "./outbox";

type Entry<T> = { account: string; id: string; value: T };

/**
 * `send` is only called for the account that is signed in. The server checks it
 * as well, as someone may have signed in since in another tab.
 */
export function createAccountOutbox<T>(
  name: string,
  send: (account: string, id: string, value: T) => Promise<boolean>,
) {
  let signedIn: string | null = null;
  const outbox = createOutbox<Entry<T>>(name, async (_, { account, id, value }) =>
    account === signedIn && (await send(account, id, value)));
  const keyOf = (account: string, id: string) => `${account} ${id}`;

  async function entries(account: string | null): Promise<[string, T][]> {
    const held = await outbox.entries();
    return held.flatMap(([, entry]) => (entry.account === account ? [[entry.id, entry.value] as [string, T]] : []));
  }

  return {
    put: (account: string, id: string, value: T) => outbox.put(keyOf(account, id), { account, id, value }),
    entries,
    /** Forgets one of the account's, or all of them, without sending. */
    async drop(account: string, id?: string): Promise<void> {
      const ids = id === undefined ? (await entries(account)).map(([held]) => held) : [id];
      await Promise.all(ids.map((held) => outbox.drop(keyOf(account, held))));
    },
    /** Sends what waits for `account`. The rest stays until its own is signed in. */
    flush(account: string | null): Promise<void> {
      signedIn = account;
      return outbox.flush();
    },
  };
}
