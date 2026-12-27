import { expect, test } from "@playwright/test";

test("/app opens the app home", async ({ page }) => {
  // A returning patient: without a chosen language the app asks for one first.
  await page.request.put("/api/prefs", { data: { language: "en-IN" } });
  await page.goto("/app");

  await expect(page).toHaveURL("/app");
  await expect(page).toHaveTitle("Nuskha");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, explained");
  // S6: the safety line is shown on home.
  await expect(page.getByRole("contentinfo")).toContainText(
    "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
  );
});

test("on iOS the installed app draws behind the status bar", async ({ page }) => {
  await page.goto("/app");
  const meta = (name: string) => page.locator(`meta[name="${name}"]`);

  await expect(meta("viewport")).toHaveAttribute("content", /viewport-fit=cover/);
  await expect(meta("apple-mobile-web-app-capable")).toHaveAttribute("content", "yes");
  await expect(meta("apple-mobile-web-app-status-bar-style")).toHaveAttribute("content", "black-translucent");
  // The haze starts at the very top of the screen.
  expect((await page.locator("[data-haze]").boundingBox())!.y).toBe(0);
});
