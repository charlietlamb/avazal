import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const ACME = "ask_01acmewebhookretriescharli";
const ACME_TITLE = "Can you check the Acme webhook retries before their call?";
const ACME_URL = new RegExp(ACME);
const HALCYON = "ask_01halcyonssorenewal0000000";
const ASKED = /asked you in/;
const INBOX_LINK = /^Inbox/;
const ACME_ROW = /Acme webhook retries/;
const OPEN_IN_SLACK = /Open in Slack/;
const SLACK_URL = /slack\.com/;
const WAITING = { bulk: false, waiting: true };
const WAITING_HEADING = /^Waiting/;

const detail = (page: Page) => page.locator("main");
const needsYouCount = (page: Page) =>
  page.getByRole("link", { name: INBOX_LINK }).first();

const failing = (page: Page, operations: readonly string[]) =>
  page.evaluate((fail) => {
    window.__LEDGER_FIXTURE__ = { ...window.__LEDGER_FIXTURE__, fail };
  }, operations);

mockOnly();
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
  await expect(page).not.toHaveURL(ACME_URL);
  await page.keyboard.press("k");
  await expect(page).toHaveURL(ACME_URL);
  expect(errors).toEqual([]);
});

test("a missing ask keeps the list up", async ({ page }) => {
  await openLedger(page, "/inbox?open=ask_missing");
  await expect(page.getByText("This item isn’t available")).toBeVisible();
  await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
});

test("E marks done and rolls back when the write fails", async ({ page }) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  const counts = needsYouCount(page);
  await expect(counts).toContainText("7");
  await failing(page, ["inbox.mark"]);
  await page.keyboard.press("e");
  await expect(page.getByText("Couldn't update it")).toBeVisible();
  await expect(counts).toContainText("7");
  await failing(page, []);
  await page.keyboard.press("e");
  await expect(page.getByText("Marked done")).toBeVisible();
  await expect(counts).toContainText("6");
  await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(counts).toContainText("7");
});

test("Done turns off as soon as it is pressed, so a second E marks nothing", async ({
  page,
}) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  const done = detail(page).getByRole("button", { name: "Done" });
  const counts = needsYouCount(page);
  await expect(counts).toContainText("7");
  await page.keyboard.press("e");
  await expect(done).toBeDisabled();
  await page.keyboard.press("e");
  await expect(page.getByText("Marked done")).toBeVisible();
  await expect(counts).toContainText("6");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(done).toBeEnabled();
  await expect(counts).toContainText("7");
});

test("the Undo toast sits above the footer's actions", async ({ page }) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  await expect(needsYouCount(page)).toContainText("7");
  await page.keyboard.press("e");
  const toast = page.locator("[data-sonner-toast]");
  await expect(toast.getByRole("button", { name: "Undo" })).toBeVisible();
  const footerTop = (await detail(page).locator("footer").boundingBox())?.y;
  await expect
    .poll(async () => {
      const box = await toast.boundingBox();
      return box === null ? Number.POSITIVE_INFINITY : box.y + box.height;
    })
    .toBeLessThanOrEqual(footerTop ?? 0);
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
  const open = detail(page).getByRole("link", { name: OPEN_IN_SLACK });
  await expect(open).toHaveAttribute("href", SLACK_URL);
  await expect(open).toHaveAttribute("target", "_blank");
  const popup = page.waitForEvent("popup");
  await page.keyboard.press("ControlOrMeta+Enter");
  expect((await popup).url()).toContain("slack.com");
});

for (const scheme of ["light", "dark"] as const) {
  test(`screenshot ${scheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openLedger(page, `/inbox?open=${ACME}`);
    await expect(
      detail(page).getByRole("heading", { name: ACME_TITLE })
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`inbox-${scheme}.png`) });
    await openLedger(page, "/chains/ENG-412", WAITING);
    await page.screenshot({ path: info.outputPath(`chain-${scheme}.png`) });
  });
}

test("the header shows the asker's photo when someone else moved the ask", async ({
  page,
}, info) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await openLedger(page, `/inbox?open=${HALCYON}`, WAITING);
    const photo = detail(page)
      .getByText(ASKED)
      .locator("xpath=preceding-sibling::img");
    await expect(photo).toHaveAttribute("src", "/demo/avatars/ingrid.svg");
    await expect(photo).toHaveJSProperty("complete", true);
    await page.screenshot({
      path: info.outputPath(`inbox-asker-photo-${scheme}.png`),
    });
  }
});

test("the chain lists who is waiting, in the server's order", async ({
  page,
}) => {
  await openLedger(page, "/chains/ENG-412", WAITING);
  const waiting = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: WAITING_HEADING }) });
  await expect(waiting.locator("h3")).toHaveText("Waiting3");
  await expect(waiting.locator(":scope > div")).toHaveText([
    "MMaya asked CharlieNeeds reply",
    "Ines asked DanNeeds reply",
    "MMaya asked CharlieAnswered",
  ]);
});
