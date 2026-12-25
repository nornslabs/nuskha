import { vi } from "vitest";

// Tests call route handlers directly, outside a Next request, where
// connection() would throw.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
