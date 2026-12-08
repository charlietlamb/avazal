import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";
import { triggerRow } from "../trigger-seed";

const LEGACY = "Watch new posts in #shipped";
const NOTE = "Send me a note about Slack activity";
const SLACK = /^Slack/;
const CHANNELS = /^Channels/;
const MESSAGES = /^Messages$/;
const MESSAGES_IN_SHIPPED = "Messages in #shipped";
const SHOTS =
  process.env.SHOTS_DIR ??
  join(import.meta.dirname, "../test-results/trigger-shots");

const whenChip = (page: Page) =>
  page.getByRole("dialog").locator('[data-design="when-chip"]');

const openSlack = async (page: Page) => {
  await whenChip(page).click();
  await page.getByRole("menuitem", { name: SLACK }).click();
};

const closeMenu = async (page: Page) => {
  await page.getByRole("dialog").getByRole("heading", { level: 2 }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
};

test.describe("Ledger Slack triggers", () => {
  mockOnly();

  for (const colorScheme of ["light", "dark"] as const) {
    test(`creates and edits Slack rules (${colorScheme})`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme });
      await openLedger(page, "/triggers", { bulk: false, slackTriggers: true });
      const legacy = triggerRow(page, LEGACY);
      await expect(legacy).toBeVisible();
      await expect(legacy).toHaveCSS("height", "48px");
      await expect(legacy).toContainText(`Slack · ${MESSAGES_IN_SHIPPED}`);
      await expect(legacy).toContainText("Messages you");
      await expect(legacy).toContainText("No runs yet");
      await expect(page.getByRole("heading", { name: "Just you" })).toHaveCount(
        0
      );
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-trigger-list-${colorScheme}.png`),
      });

      const toggle = legacy.getByRole("switch", { name: `${LEGACY} on` });
      await toggle.click();
      await expect(toggle).not.toBeChecked();
      await expect(legacy).toContainText("Off");
      await toggle.click();
      await expect(toggle).toBeChecked();

      await legacy.getByRole("button", { name: `Open ${LEGACY}` }).click();
      await page.getByRole("button", { name: `${LEGACY} actions` }).click();
      await page.getByRole("menuitem", { name: "Edit" }).click();
      await expect(whenChip(page)).toContainText(MESSAGES_IN_SHIPPED);
      await openSlack(page);
      await page.getByRole("menuitem", { name: CHANNELS }).click();
      await expect(
        page.getByRole("menuitemcheckbox", { name: "shipped" })
      ).toBeChecked();
      await closeMenu(page);
      const dialog = page.getByRole("dialog");
      const note = dialog.getByRole("textbox", { name: "Describe a trigger" });
      await note.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Thanks.");
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect(dialog).toBeHidden();
      await page
        .getByRole("link", { name: "Triggers", exact: true })
        .last()
        .click();
      await expect(triggerRow(page, "Thanks.")).toContainText(
        `Slack · ${MESSAGES_IN_SHIPPED}`
      );

      await page.getByRole("button", { name: "New trigger" }).click();
      await openSlack(page);
      await expect(
        page.getByRole("menuitemcheckbox", { name: "Include bots" })
      ).toHaveCount(0);
      await expect(
        page.getByRole("menuitemcheckbox", { name: "All channels" })
      ).toHaveCount(0);
      await expect(
        page.getByRole("menuitem", { name: CHANNELS })
      ).toBeVisible();
      await expect(page.getByRole("menuitem", { name: MESSAGES })).toHaveCount(
        0
      );
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-picker-${colorScheme}.png`),
      });

      await page.getByRole("menuitem", { name: CHANNELS }).click();
      const shipped = page.getByRole("menuitemcheckbox", { name: "shipped" });
      await shipped.click();
      await expect(shipped).toBeChecked();
      await expect(whenChip(page)).toContainText("Messages in #shipped");
      await page.keyboard.press("Escape");
      await page
        .getByRole("menuitem", { name: "Remove Slack trigger" })
        .click();
      await expect(whenChip(page)).toHaveText("Add a trigger");
      await openSlack(page);
      await page.getByRole("menuitem", { name: CHANNELS }).click();
      await shipped.click();
      await closeMenu(page);
      await note.click();
      await page.keyboard.type(NOTE);
      await expect(note).toHaveText(NOTE);
      await dialog.getByRole("button", { name: "Create trigger" }).click();
      await expect(dialog).toBeHidden();
      await expect(triggerRow(page, NOTE)).toContainText(
        `Slack · ${MESSAGES_IN_SHIPPED}`
      );
    });
  }
});
