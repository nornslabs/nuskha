import { expect, test } from "@playwright/test";

test("an operator sees the state of all three services on a phone", async ({ page }) => {
  const bodies: Promise<string>[] = [];
  page.on("response", (response) => {
    // Redirects and aborted prefetches have no body to read.
    bodies.push(response.text().catch(() => ""));
  });

  await page.goto("/health");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Service health");
  await expect(page.getByRole("listitem")).toHaveText([
    "SarvamReachable",
    "DatabaseReachable",
    "File storageReachable",
  ]);
  // R1.7: no secret or setting name reaches the browser.
  const everything = (await Promise.all(bodies)).join("\n");
  expect(everything).not.toMatch(/e2e-secret|SARVAM_API_KEY|SERVICE_ROLE_KEY|BLOB_READ_WRITE/);
});

test("the health report is measured on each request, not frozen at build time", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(response.headers()["x-nextjs-cache"]).toBeUndefined();
});
