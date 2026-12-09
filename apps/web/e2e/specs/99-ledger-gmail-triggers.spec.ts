import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";
import { triggerRow } from "../trigger-seed";

const MAILBOX = { id: "mailbox-1", email: "viewer@example.test" };
const NEW_MAIL = "New inbox mail";
const RENAMED = "My inbox mail";
const SAVED = "Watch my Gmail inbox";
const GMAIL = /^Gmail/;
const TRIGGERS_URL = /\/triggers$/;
const SHOTS =
  process.env.SHOTS_DIR ??
  join(import.meta.dirname, "../test-results/trigger-shots");

test.describe("Ledger Gmail triggers", () => {
  mockOnly();
  test.use({ actionTimeout: 15_000 });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`saves, edits and re-enables a private Gmail trigger (${colorScheme})`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.addInitScript(
        (mode) => localStorage.setItem("theme", mode),
        colorScheme
      );
      await openLedger(page, "/triggers", {
        bulk: false,
        gmailTriggerMailbox: MAILBOX,
      });
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${colorScheme}\\b`)
      );
      await page.getByRole("button", { name: "New trigger" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "When" }).click();
      const gmail = page.getByRole("menuitem", { name: GMAIL });
      await expect(gmail).toContainText(MAILBOX.email);
      await gmail.click();
      await page.getByRole("menuitem", { name: NEW_MAIL }).click();
      await expect(
        dialog.getByText("In Avazal", { exact: true })
      ).toBeVisible();
      await expect(dialog.getByRole("textbox")).toHaveCount(0);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-gmail-create-${colorScheme}.png`),
      });
      await dialog.getByRole("button", { name: "Create trigger" }).click();
      await expect(dialog).toBeHidden();
      const row = triggerRow(page, NEW_MAIL);
      await expect(row).toContainText(`Gmail · ${NEW_MAIL}`);
      await expect(row).toContainText("In Avazal");
      await expect(
        row.getByRole("switch", { name: `${NEW_MAIL} on` })
      ).toBeChecked();
      await row.getByRole("button", { name: `Open ${NEW_MAIL}` }).click();
      await page.getByRole("button", { name: `${NEW_MAIL} actions` }).click();
      await page.getByRole("menuitem", { name: "Edit" }).click();
      await expect(dialog.getByRole("button", { name: "When" })).toBeDisabled();
      await dialog.getByRole("textbox", { name: "Name" }).fill(RENAMED);
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(
        page.getByRole("heading", { level: 1, name: RENAMED })
      ).toBeVisible();
      const enabled = page.getByRole("switch", { name: `${RENAMED} on` });
      await enabled.click();
      await expect(enabled).not.toBeChecked();
      await expect(page.getByText("Off", { exact: true })).toBeVisible();
      await enabled.click();
      await expect(enabled).toBeChecked();
      await expect(
        page.getByText("On · no runs yet", { exact: true })
      ).toBeVisible();
      await page.getByRole("button", { name: `${RENAMED} actions` }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await dialog.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(page).toHaveURL(TRIGGERS_URL);
      await expect(triggerRow(page, RENAMED)).toHaveCount(0);
    });
  }

  test("shows saved rules and generic run history even without a ready mailbox", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openLedger(page, "/triggers", {
      bulk: false,
      savedGmailTrigger: MAILBOX,
    });
    await page.getByRole("button", { name: "New trigger" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "When" }).click();
    await expect(page.getByRole("menuitem", { name: "GitHub" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: GMAIL })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeHidden();

    await triggerRow(page, SAVED)
      .getByRole("button", { name: `Open ${SAVED}` })
      .click();
    const detail = page.locator('[data-design="trigger-detail"]');
    await expect(detail.getByText("In Avazal", { exact: true })).toBeVisible();
    const run = page.locator('[data-design="pane-run"]');
    await expect(run).toContainText("Recorded · New Gmail mail was received.");
    await expect(run.getByRole("link")).toHaveCount(0);
    await page.screenshot({
      animations: "disabled",
      path: join(SHOTS, "ledger-gmail-detail.png"),
    });
    const enabled = detail.getByRole("switch", { name: `${SAVED} on` });
    await enabled.click();
    await expect(enabled).not.toBeChecked();
    await enabled.click();
    await expect(
      page.getByText("Check your Gmail connection and try again.")
    ).toBeVisible();
    await expect(enabled).not.toBeChecked();
  });
});
