import { beforeEach, vi } from "vitest";
import { fakes, fakeServices } from "@/lib/fakes";
import { cleanupContract } from "../contract/cleanup";

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  fakes.reset();
});

cleanupContract(() => fakeServices, { userId: "00000000-0000-4000-8000-000000000001" });
