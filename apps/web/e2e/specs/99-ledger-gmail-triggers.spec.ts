import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";
import { triggerRow } from "../trigger-seed";

const MAILBOX = { id: "mailbox-1", email: "viewer@example.test" };
const NEW_MAIL = "New inbox mail";
const NOTE = "Let me know I have new mail";
const EDITED = "Send me a short inbox reminder";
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
      const prompt = dialog.getByRole("textbox", {
        name: "Describe a trigger",
      });
      const create = dialog.getByRole("button", { name: "Create trigger" });
      await expect(prompt).toBeVisible();
      await expect(dialog.getByText("A note to DM you…")).toBeVisible();
      await expect(create).toBeDisabled();
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-gmail-create-${colorScheme}.png`),
      });
      await prompt.fill(NOTE);
      await create.click();
      await expect(dialog).toBeHidden();
      const row = triggerRow(page, NOTE);
      await expect(row).toContainText(`Gmail · ${NEW_MAIL}`);
      await expect(row).toContainText("Messages you");
      await expect(
        row.getByRole("switch", { name: `${NOTE} on` })
      ).toBeChecked();
      await row.getByRole("button", { name: `Open ${NOTE}` }).click();
      await page.getByRole("button", { name: `${NOTE} actions` }).click();
      await page.getByRole("menuitem", { name: "Edit" }).click();
      await expect(dialog.getByRole("button", { name: "When" })).toBeDisabled();
      await expect(prompt).toHaveText(NOTE);
      await prompt.fill(EDITED);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-gmail-edit-${colorScheme}.png`),
      });
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(
        page.getByRole("heading", { level: 1, name: EDITED })
      ).toBeVisible();
      const enabled = page.getByRole("switch", { name: `${EDITED} on` });
      await enabled.click();
      await expect(enabled).not.toBeChecked();
      await expect(page.getByText("Off", { exact: true })).toBeVisible();
      await enabled.click();
      await expect(enabled).toBeChecked();
      await expect(
        page.getByText("On · no runs yet", { exact: true })
      ).toBeVisible();
      await page.getByRole("button", { name: `${EDITED} actions` }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await dialog.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(page).toHaveURL(TRIGGERS_URL);
      await expect(triggerRow(page, EDITED)).toHaveCount(0);
    });
  }

  test("keeps a saved in-app Gmail rule editable without Slack but blocks a switch to DMs", async ({
    page,
  }) => {
    await openLedger(page, "/triggers", {
      gmailTriggerMailbox: MAILBOX,
      savedGmailTrigger: MAILBOX,
      slackConnected: false,
    });
    await triggerRow(page, SAVED)
      .getByRole("button", { name: `Open ${SAVED}` })
      .click();
    await page.getByRole("button", { name: `${SAVED} actions` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog");
    const prompt = dialog.getByRole("textbox", { name: "Describe a trigger" });
    const save = dialog.getByRole("button", { name: "Save", exact: true });
    const fixed = "New Gmail mail was received.";
    await expect(prompt).toHaveText(fixed);
    await expect(save).toBeEnabled();
    await prompt.fill(EDITED);
    await expect(dialog.getByRole("status")).toContainText("Connect Slack");
    await expect(save).toBeDisabled();
    await prompt.fill(fixed);
    await expect(save).toBeEnabled();
    await save.click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText("In Avazal", { exact: true }).last()
    ).toBeVisible();
  });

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
