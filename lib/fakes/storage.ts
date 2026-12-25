import type { StorageService } from "@/lib/services/types";
import { respond, state } from "./state";

export const fakeStorage: StorageService = {
  ping: () => respond("storage"),

  async save(path, data, contentType) {
    await respond("storage");
    state.files.set(path, { data: data.slice(), contentType });
  },

  async read(path) {
    await respond("storage");
    const file = state.files.get(path);
    if (!file) return null;
    return { body: new Blob([file.data.slice()]).stream(), contentType: file.contentType };
  },

  async delete(path) {
    await respond("storage");
    state.files.delete(path);
  },

  async list(prefix) {
    await respond("storage");
    return [...state.files.keys()].filter((path) => path.startsWith(prefix));
  },
};
