import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";

const ACME = "ask_01acmewebhookretriescharli";
const ACME_TITLE = "Can you check the Acme webhook retries before their call?";

const detail = (page: Page) => page.locator("main");
const row = (page: Page, title: RegExp) =>
  page.getByRole("link", { name: title });
const needsYouCount = (page: Page) =>
  page.getByRole("link", { name: /^Inbox/ }).first();

const failing = (page: Page, operations: readonly string[]) =>
  page.evaluate((fail) => {
    window.__LEDGER_FIXTURE__ = { ...window.__LEDGER_FIXTURE__, fail };
  }, operations);

test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

test("opens an ask and walks the list with j and k", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openLedger(page, `/inbox?open=${ACME}`);
  await expect(
    detail(page).getByRole("heading", { name: ACME_TITLE })
  ).toBeVisible();
  await expect(detail(page).getByText("Checks failing")).toBeVisible();
  await page.keyboard.press("j");
  await expect(page).not.toHaveURL(new RegExp(ACME));
  await page.keyboard.press("k");
  await expect(page).toHaveURL(new RegExp(ACME));
  expect(errors).toEqual([]);
});

test("E marks done and rolls back when the write fails", async ({ page }) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  const counts = needsYouCount(page);
  await expect(counts).toContainText("5");
  await failing(page, ["inbox.mark"]);
  await page.keyboard.press("e");
  await expect(page.getByText("Couldn't update it")).toBeVisible();
  await expect(counts).toContainText("5");
  await failing(page, []);
  await page.keyboard.press("e");
  await expect(page.getByText("Marked done")).toBeVisible();
  await expect(counts).toContainText("4");
  await expect(row(page, /Acme webhook retries/)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(counts).toContainText("5");
});

test("+ links the thread to a chain", async ({ page }) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  await detail(page).getByRole("button", { name: "Link to a chain" }).click();
  const choice = page.getByRole("menuitem").first();
  const key = (await choice.locator("span.font-medium").textContent()) ?? "";
  await choice.click();
  await expect(page.getByText(`Linked to ${key}`)).toBeVisible();
});

test("Open in Slack opens the source thread", async ({ page }) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  const open = detail(page).getByRole("link", { name: /Open in Slack/ });
  await expect(open).toHaveAttribute("href", /slack\.com/);
  await expect(open).toHaveAttribute("target", "_blank");
  const popup = page.waitForEvent("popup");
  await page.keyboard.press("ControlOrMeta+Enter");
  expect((await popup).url()).toContain("slack.com");
});
