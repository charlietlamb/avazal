import { expect, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

test.use({ storageState: { cookies: [], origins: [] } });

test("Use test org signs in and lands on the inbox", async ({ page }) => {
  await signInWithTestOrg(page);
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(page.locator("[data-thread]").first()).toBeVisible();
});
