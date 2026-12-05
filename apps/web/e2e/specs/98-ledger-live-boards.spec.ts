import { expect, type Page, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const ROLE = /^(Owner|Admin|Member)$/;

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const header = (page: Page, title: string) =>
  page
    .getByRole("heading", { level: 1, name: title, exact: true })
    .locator("..");

test("live boards drop the Sample data badge and boards still on the mock keep it", async ({
  page,
}) => {
  await signInWithTestOrg(page);

  await page.goto("/settings/members");
  const members = header(page, "Members");
  await expect(members).toBeVisible({ timeout: LOADED });
  await expect(members.getByText("Sample data")).toHaveCount(0);
  await expect(page.getByText(ROLE).first()).toBeVisible();
  await expect(page.getByText("Priya")).toHaveCount(0);

  await page.goto("/");
  await expect(header(page, "Log").getByText("Sample data")).toBeVisible({
    timeout: LOADED,
  });
});
