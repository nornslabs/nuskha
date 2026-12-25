import { expect, test } from "@playwright/test";

test("a visitor opening / lands on the app home", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL("/app");
  await expect(page).toHaveTitle("Nuskha");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your prescription, explained");
  // S6: the safety line is shown on home.
  await expect(page.getByRole("contentinfo")).toHaveText(
    "This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.",
  );
});
