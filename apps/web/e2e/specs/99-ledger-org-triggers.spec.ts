import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";
import { triggerRow } from "../trigger-seed";

const MAILBOX = { id: "mailbox-1", email: "viewer@example.test" };
const SLACK = /^Slack/;
const CHANNELS = /^Channels/;
const ORGANIZATION = /^Organization/;
const GMAIL = /^Gmail/;
const SHOTS =
  process.env.SHOTS_DIR ??
  join(import.meta.dirname, "../test-results/trigger-shots");

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true });

const openDialog = async (page: Page, member = false) => {
  await openLedger(page, "/triggers", {
    bulk: false,
    gmailTriggerMailbox: MAILBOX,
    member,
    slackTriggers: true,
  });
  await page.getByRole("button", { name: "New trigger" }).click();
  return page.getByRole("dialog");
};

test.describe("Ledger organization triggers", () => {
  mockOnly();

  for (const colorScheme of ["light", "dark"] as const) {
    test(`an admin creates an organization trigger (${colorScheme})`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.addInitScript(
        (mode) => localStorage.setItem("theme", mode),
        colorScheme
      );
      const dialog = await openDialog(page);
      const owner = dialog.getByRole("radiogroup", { name: "Owner" });
      await expect(
        owner.getByRole("radio", { name: "Personal" })
      ).toBeChecked();
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `org-trigger-dialog-personal-${colorScheme}.png`),
      });

      await owner.getByRole("radio", { name: "Organization" }).click();
      await dialog.locator('[data-design="when-chip"]').click();
      await expect(page.getByRole("menuitem", { name: SLACK })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: GMAIL })).toHaveCount(0);
      await page.getByRole("menuitem", { name: SLACK }).click();
      await page.getByRole("menuitem", { name: CHANNELS }).click();
      await page.getByRole("menuitemcheckbox", { name: "shipped" }).click();
      await page.keyboard.press("Escape");
      await dialog.getByRole("heading", { level: 2 }).click();
      const note = dialog.getByRole("textbox", { name: "Describe a trigger" });
      await note.click();
      await page.keyboard.type("Tell everyone about #ship");
      await page.getByRole("option").filter({ hasText: "shipped" }).click();
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `org-trigger-dialog-organization-${colorScheme}.png`),
      });
      await dialog.getByRole("button", { name: "Create trigger" }).click();
      await expect(dialog).toBeHidden();

      const section = page
        .locator("section")
        .filter({ has: heading(page, "Organization") });
      await expect(section.locator('[data-design="trigger-row"]')).toHaveCount(
        1
      );
      await expect(heading(page, "Personal")).toBeVisible();
      await expect(triggerRow(page, "Tell everyone")).toBeVisible();
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `org-trigger-list-${colorScheme}.png`),
      });
    });
  }

  test("a member sees Organization unavailable", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const dialog = await openDialog(page, true);
    const owner = dialog.getByRole("radiogroup", { name: "Owner" });
    const organization = owner.getByRole("radio", { name: ORGANIZATION });
    await expect(organization).toBeDisabled();
    await expect(organization).toContainText("Admins only");
    await expect(owner.getByRole("radio", { name: "Personal" })).toBeChecked();
    await page.screenshot({
      animations: "disabled",
      path: join(SHOTS, "org-trigger-dialog-member.png"),
    });
  });
});
