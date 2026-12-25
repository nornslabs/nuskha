import "server-only";
import { fakeServices } from "@/lib/fakes";
import { realServices } from "./real";
import type { Services } from "./types";

/**
 * The one place route handlers and pages get Sarvam, database and storage.
 * NUSKHA_FAKES=1 swaps in the fakes, for tests and for running without accounts.
 */
export function getServices(): Services {
  if (process.env.NUSKHA_FAKES !== "1") return realServices;
  // `vercel dev` runs on a developer's machine, so "development" is let through.
  if (["production", "preview"].includes(process.env.VERCEL_ENV ?? "")) {
    throw new Error("NUSKHA_FAKES must not be set on a Vercel deployment");
  }
  return fakeServices;
}
