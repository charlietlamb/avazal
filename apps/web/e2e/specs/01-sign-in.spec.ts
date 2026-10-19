import { expect, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const INBOX_URL = /\/inbox/;

test.use({ storageState: { cookies: [], origins: [] } });

test("Use test org signs in and lands on the inbox", async ({ page }) => {
  await signInWithTestOrg(page);
  await expect(page).toHaveURL(INBOX_URL);
  await expect(page.locator("[data-thread]").first()).toBeVisible();
});
