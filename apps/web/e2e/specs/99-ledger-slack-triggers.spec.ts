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
const WRITERS = "writers-room";
const RECORDED_CHANNELS = [
  { id: "C0SHIPPED", name: "shipped", workspace: "Acme" },
  ...Array.from({ length: 51 }, (_, index) => ({
    id: `C0PROJECT${index}`,
    name: `studio-project-${String(index + 1).padStart(2, "0")}`,
    workspace: "Studio",
  })),
  { id: "C0WRITERS", name: WRITERS, workspace: "Studio" },
];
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

  test("keeps a saved channel that is no longer available", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openLedger(page, "/triggers", {
      bulk: false,
      recordedTriggerChannels: [],
      slackTriggers: true,
    });
    await triggerRow(page, LEGACY)
      .getByRole("button", { name: `Open ${LEGACY}` })
      .click();
    await page.getByRole("button", { name: `${LEGACY} actions` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const unavailable = page.getByRole("menuitemcheckbox", {
      name: "Unavailable channel · C0SHIPPED",
    });
    await openSlack(page);
    await page.getByRole("menuitem", { name: CHANNELS }).click();
    await expect(unavailable).toBeChecked();
    await closeMenu(page);
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("textbox", { name: "Describe a trigger" })
      .fill(NOTE);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("heading", { level: 1, name: NOTE })
    ).toBeVisible();
    await page.getByRole("button", { name: `${NOTE} actions` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await openSlack(page);
    await page.getByRole("menuitem", { name: CHANNELS }).click();
    await expect(unavailable).toBeChecked();
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`creates and edits Slack rules (${colorScheme})`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme });
      await openLedger(page, "/triggers", {
        bulk: false,
        recordedTriggerChannels: RECORDED_CHANNELS,
        slackTriggers: true,
      });
      const legacy = triggerRow(page, LEGACY);
      await expect(
        page
          .locator("section")
          .filter({
            has: page.getByRole("heading", { name: "Personal", exact: true }),
          })
          .getByRole("button", { name: `Open ${LEGACY}` })
      ).toBeVisible();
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

      const listSearch = page.getByRole("searchbox", {
        name: "Search triggers",
      });
      const preview = triggerRow(page, "Preview deploys");
      const production = triggerRow(page, "Production deploys");
      await listSearch.focus();
      await page.keyboard.type("  SLACK #shipped  ");
      await expect(legacy).toBeVisible();
      await expect(production).toHaveCount(0);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-trigger-search-${colorScheme}.png`),
      });
      await listSearch.press("Escape");
      await expect(listSearch).toHaveValue("");
      await expect(production).toBeVisible();
      await listSearch.fill("Preview deploys");
      await expect(preview).toBeVisible();
      await expect(legacy).toHaveCount(0);
      await listSearch.fill("Posts in #design");
      await expect(preview).toBeVisible();
      await expect(production).toHaveCount(0);
      await listSearch.fill("no such trigger");
      await expect(
        page.getByText("No triggers match this search")
      ).toBeVisible();
      await page.getByRole("button", { name: "Clear search" }).click();
      await expect(listSearch).toBeFocused();
      await expect(listSearch).toHaveValue("");
      await expect(legacy).toBeVisible();
      await expect(production).toBeVisible();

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
      const writers = page.getByRole("menuitemcheckbox", { name: WRITERS });
      await expect(writers).toHaveCount(1);
      await expect(
        page.getByRole("menuitemcheckbox", { name: "team", exact: true })
      ).toHaveCount(0);

      const search = page.getByRole("textbox", { name: "Search channels" });
      await search.fill("no such channel");
      await expect(page.getByText("No results", { exact: true })).toBeVisible();
      await search.fill("  WRITERS  ");
      await expect(shipped).toHaveCount(0);
      await expect(writers).toBeVisible();
      await search.press("Enter");
      await expect(writers).toBeChecked();
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-channel-search-${colorScheme}.png`),
      });
      await closeMenu(page);
      await note.click();
      await page.keyboard.type("#writers");
      await expect(
        page.getByRole("option").filter({ hasText: WRITERS })
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await note.fill(NOTE);
      await expect(note).toHaveText(NOTE);
      await dialog.getByRole("button", { name: "Create trigger" }).click();
      await expect(dialog).toBeHidden();
      await expect(triggerRow(page, NOTE)).toContainText(
        `Slack · Messages in #${WRITERS}`
      );
      await triggerRow(page, NOTE)
        .getByRole("button", { name: `Open ${NOTE}` })
        .click();
      await page.getByRole("button", { name: `${NOTE} actions` }).click();
      await page.getByRole("menuitem", { name: "Edit" }).click();
      await openSlack(page);
      await page.getByRole("menuitem", { name: CHANNELS }).click();
      await expect(writers).toBeChecked();
    });
  }
});
