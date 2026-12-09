import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";
import { triggerRow } from "../trigger-seed";

const LEGACY = "Watch new posts in #shipped";
const NOTE = "Send me a note about Slack activity";
const ANY_NOTE = "Watch all recorded Slack channels";
const SLACK = /^Slack/;
const CHANNELS = /^Channels/;
const MESSAGES = /^Messages$/;
const WRITERS = "writers-room";
const RECORDED_CHANNELS = [
  { id: "C0SHIPPED", name: "shipped", workspace: "Acme" },
  { id: "C0WRITERS", name: WRITERS, workspace: "Studio" },
  ...Array.from({ length: 51 }, (_, index) => ({
    id: `C0PROJECT${index}`,
    name: `studio-project-${String(index + 1).padStart(2, "0")}`,
    workspace: "Studio",
  })),
];
const MESSAGES_IN_SHIPPED = "Messages in #shipped";
const MESSAGES_IN_ANY = "Messages in any channel";
const MESSAGES_IN_TWO = "Messages in 2 channels";
const PAGE_READY_MS = 60_000;
const SHOTS =
  process.env.SHOTS_DIR ??
  join(import.meta.dirname, "../test-results/trigger-shots");

const whenChip = (page: Page) =>
  page.getByRole("dialog").locator('[data-design="when-chip"]');

const channel = (page: Page, name: string) =>
  page.getByRole("menuitemcheckbox", { name, exact: true });

const openSlack = async (page: Page) => {
  await whenChip(page).click();
  await page.getByRole("menuitem", { name: SLACK }).click();
};

const openChannels = (page: Page) =>
  page.getByRole("menuitem", { name: CHANNELS }).click();

const openList = (page: Page) =>
  page.getByRole("link", { name: "Triggers", exact: true }).last().click();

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
      .click({ timeout: PAGE_READY_MS });
    await page.getByRole("button", { name: `${LEGACY} actions` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const unavailable = page.getByRole("menuitemcheckbox", {
      name: "Unavailable channel · C0SHIPPED",
    });
    await openSlack(page);
    await openChannels(page);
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
    await openChannels(page);
    await expect(unavailable).toBeChecked();
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`creates and edits Slack rules (${colorScheme})`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.addInitScript(
        (mode) => localStorage.setItem("theme", mode),
        colorScheme
      );
      await openLedger(page, "/triggers", {
        bulk: false,
        recordedTriggerChannels: RECORDED_CHANNELS,
        slackTriggers: true,
      });
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${colorScheme}\\b`)
      );
      const legacy = triggerRow(page, LEGACY);
      await expect(
        page
          .locator("section")
          .filter({
            has: page.getByRole("heading", { name: "Personal", exact: true }),
          })
          .getByRole("button", { name: `Open ${LEGACY}` })
      ).toBeVisible({ timeout: PAGE_READY_MS });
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
      await openChannels(page);
      await expect(channel(page, "shipped")).toBeChecked();
      await expect(channel(page, "Any channel")).not.toBeChecked();
      await closeMenu(page);
      const dialog = page.getByRole("dialog");
      const note = dialog.getByRole("textbox", { name: "Describe a trigger" });
      await note.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Thanks.");
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect(dialog).toBeHidden();
      await openList(page);
      await expect(triggerRow(page, "Thanks.")).toContainText(
        `Slack · ${MESSAGES_IN_SHIPPED}`
      );

      await page.getByRole("button", { name: "New trigger" }).click();
      await openSlack(page);
      await expect(
        page.getByRole("menuitemcheckbox", { name: "Include bots" })
      ).toHaveCount(0);
      await expect(
        page.getByRole("menuitem", { name: CHANNELS })
      ).toBeVisible();
      await expect(page.getByRole("menuitem", { name: MESSAGES })).toHaveCount(
        0
      );
      await openChannels(page);
      const any = channel(page, "Any channel");
      const shipped = channel(page, "shipped");
      const writers = channel(page, WRITERS);
      await expect(any).not.toBeChecked();
      await shipped.click();
      await expect(shipped).toBeChecked();
      await expect(shipped).toBeDisabled();
      await expect(whenChip(page)).toContainText(MESSAGES_IN_SHIPPED);
      await page.keyboard.press("Escape");
      await page
        .getByRole("menuitem", { name: "Remove Slack trigger" })
        .click();
      await expect(whenChip(page)).toHaveText("Add a trigger");
      await openSlack(page);
      await openChannels(page);
      await any.click();
      await expect(any).toBeChecked();
      await expect(shipped).not.toBeChecked();
      await expect(whenChip(page)).toContainText(MESSAGES_IN_ANY);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-any-${colorScheme}.png`),
      });

      await closeMenu(page);
      await note.fill(NOTE);
      await dialog.getByRole("button", { name: "Create trigger" }).click();
      await expect(dialog).toBeHidden();
      const created = triggerRow(page, NOTE);
      await expect(created).toContainText(`Slack · ${MESSAGES_IN_ANY}`);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-list-any-${colorScheme}.png`),
      });
      await created.getByRole("button", { name: `Open ${NOTE}` }).click();
      const edit = async () => {
        await page.getByRole("button", { name: `${NOTE} actions` }).click();
        await page.getByRole("menuitem", { name: "Edit" }).click();
        await openSlack(page);
        await openChannels(page);
      };
      await edit();
      await expect(any).toBeChecked();
      await shipped.click();
      await expect(shipped).toBeChecked();
      await expect(any).not.toBeChecked();
      await expect(channel(page, "team")).toHaveCount(0);

      const search = page.getByRole("textbox", { name: "Search channels" });
      await search.fill("no such channel");
      await expect(page.getByText("No results", { exact: true })).toBeVisible();
      await search.fill("  WRITERS  ");
      await expect(shipped).toHaveCount(0);
      await expect(writers).toBeVisible();
      await search.press("Enter");
      await expect(writers).toBeChecked();
      await expect(whenChip(page)).toContainText(MESSAGES_IN_TWO);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-channel-search-${colorScheme}.png`),
      });
      await search.fill("");
      await expect(shipped).toBeChecked();
      await expect(writers).toBeChecked();
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-multiple-${colorScheme}.png`),
      });
      await closeMenu(page);
      await note.press("End");
      await page.keyboard.type("#writers");
      await expect(
        page.getByRole("option").filter({ hasText: WRITERS })
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await note.fill(NOTE);
      await expect(note).toHaveText(NOTE);
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect(dialog).toBeHidden();
      await openList(page);
      await expect(created).toContainText(`Slack · ${MESSAGES_IN_TWO}`);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-list-multiple-${colorScheme}.png`),
      });
      await created.getByRole("button", { name: `Open ${NOTE}` }).click();
      await edit();
      await expect(whenChip(page)).toContainText(MESSAGES_IN_TWO);
      await expect(any).not.toBeChecked();
      await expect(shipped).toBeChecked();
      await expect(writers).toBeChecked();
      await closeMenu(page);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await openList(page);
      await page.getByRole("button", { name: "New trigger" }).click();
      await openSlack(page);
      await openChannels(page);
      await any.click();
      await closeMenu(page);
      await note.fill(ANY_NOTE);
      await dialog.getByRole("button", { name: "Create trigger" }).click();
      await expect(dialog).toBeHidden();
      await expect(triggerRow(page, ANY_NOTE)).toContainText(
        `Slack · ${MESSAGES_IN_ANY}`
      );
      await expect(created).toContainText(`Slack · ${MESSAGES_IN_TWO}`);
      await page.screenshot({
        animations: "disabled",
        path: join(SHOTS, `ledger-slack-list-both-${colorScheme}.png`),
      });
    });
  }
});
