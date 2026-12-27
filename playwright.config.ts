import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
// Absolute, because testIgnore matches whole paths and this checkout may itself
// be a worktree under some other .claude/.
const LOCAL_WORKTREES = join(__dirname, ".claude", "/");

// Browser tests run on the fakes. The keys are decoys: if one ever shows up
// in the browser, a secret is leaking.
const SERVER_ENV = {
  NUSKHA_FAKES: "1",
  NUSKHA_AGENT: "",
  // As the live app runs for judges, so Home offers the ready-made results everywhere.
  DEMO_MODE: "1",
  SARVAM_API_KEY: "e2e-secret-sarvam",
  SUPABASE_SERVICE_ROLE_KEY: "e2e-secret-supabase",
  BLOB_READ_WRITE_TOKEN: "e2e-secret-blob",
  // Not where the tests open the app, so a link built from another address shows (R11.25).
  NEXT_PUBLIC_APP_URL: "https://nuskha.example",
  OPENFDA_API_KEY: "e2e-secret-openfda",
};

export default defineConfig({
  testDir: "./tests/e2e",
  testIgnore: `${LOCAL_WORKTREES}**`,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: `http://localhost:${PORT}`,
    // A returning patient: the language is already chosen. A spec about the first
    // visit empties this with test.use.
    storageState: {
      cookies: [],
      origins: [
        { origin: `http://localhost:${PORT}`, localStorage: [{ name: "nuskha.language.v1", value: "en-IN" }] },
      ],
    },
  },
  // The patient uses a mid-range Android phone.
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: [
    {
      command: `pnpm build && pnpm start --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      env: SERVER_ENV,
      timeout: 180_000,
    },
    // The same build with the agent answering, for agent-answers.spec.ts. Servers
    // start in this order, each once the one before is up, so the build is there.
    {
      command: `pnpm start --port ${PORT + 1}`,
      url: `http://localhost:${PORT + 1}`,
      reuseExistingServer: false,
      env: { ...SERVER_ENV, NUSKHA_AGENT: "1" },
      timeout: 60_000,
    },
  ],
});
