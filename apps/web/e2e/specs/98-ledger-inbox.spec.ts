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
const SELECTED_ROW = /\bbg-selected\b/;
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
  const acmeRow = page.getByRole("link", { name: ACME_ROW });
  await page.keyboard.press("j");
  await expect(page).not.toHaveURL(ACME_URL);
  await expect(acmeRow).not.toHaveClass(SELECTED_ROW);
  await page.keyboard.press("k");
  await expect(page).toHaveURL(ACME_URL);
  await expect(acmeRow).toHaveClass(SELECTED_ROW);
  expect(errors).toEqual([]);
});

test("a missing ask keeps the list up", async ({ page }) => {
  await openLedger(page, "/inbox?open=ask_missing");
  await expect(page.getByText("This item isn’t available")).toBeVisible();
  await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
});

const SLOW_WRITE_MS = 800;
const LOG_LINK = /^Log/;

const rowOrder = (page: Page) =>
  page
    .locator(`a[href*="open=ask_"]`)
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

const slowWrites = (page: Page) =>
  page.evaluate((ms) => {
    window.__LEDGER_FIXTURE__ = {
      ...window.__LEDGER_FIXTURE__,
      delay: { "inbox.mark": ms, "inbox.unmark": ms },
    };
  }, SLOW_WRITE_MS);

const openAcme = async (page: Page) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  await expect(needsYouCount(page)).toContainText("7");
};

const revisitInbox = async (page: Page) => {
  await page.getByRole("link", { name: LOG_LINK }).first().click();
  await page.getByRole("link", { name: INBOX_LINK }).first().click();
};

test("E removes the ask before the server answers, and Undo puts it back in place", async ({
  page,
}) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  const counts = needsYouCount(page);
  const row = page.getByRole("link", { name: ACME_ROW });
  await expect(counts).toContainText("7");
  const before = await rowOrder(page);
  await slowWrites(page);
  await page.keyboard.press("e");
  await expect(row).toBeHidden({ timeout: SLOW_WRITE_MS / 2 });
  await expect(counts).toContainText("6");
  const toast = page.locator("[data-sonner-toast]");
  await expect(toast).toContainText("Marked done");
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible({ timeout: SLOW_WRITE_MS / 2 });
  await expect(counts).toContainText("7");
  expect(await rowOrder(page)).toEqual(before);
  await page.waitForTimeout(SLOW_WRITE_MS * 3);
  await revisitInbox(page);
  await expect(row).toBeVisible();
  expect(await rowOrder(page)).toEqual(before);
});

test("Z undoes the latest mark", async ({ page }) => {
  await openAcme(page);
  const row = page.getByRole("link", { name: ACME_ROW });
  await page.keyboard.press("e");
  await expect(row).toBeHidden();
  await page.keyboard.press("z");
  await expect(row).toBeVisible();
});

test("a mark that stays done is gone after a refetch", async ({ page }) => {
  await openAcme(page);
  const row = page.getByRole("link", { name: ACME_ROW });
  await page.keyboard.press("e");
  await expect(row).toBeHidden();
  await revisitInbox(page);
  await expect(
    page.getByRole("link", { name: INBOX_LINK }).first()
  ).toContainText("6");
  await expect(row).toBeHidden();
});

test("E restores the ask when the write fails", async ({ page }) => {
  await openLedger(page, `/inbox?open=${ACME}`);
  const counts = needsYouCount(page);
  const row = page.getByRole("link", { name: ACME_ROW });
  await expect(counts).toContainText("7");
  await failing(page, ["inbox.mark"]);
  await page.keyboard.press("e");
  await expect(page.getByText("Couldn't update it")).toBeVisible();
  await expect(row).toBeVisible();
  await expect(counts).toContainText("7");
  await expect(
    detail(page).getByRole("button", { name: "Done" })
  ).toBeEnabled();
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

test("the Undo toast sits at the bottom centre of the panel", async ({
  page,
}) => {
  await openAcme(page);
  await page.keyboard.press("e");
  const toast = page.locator("[data-sonner-toast]");
  await expect(toast.getByRole("button", { name: "Undo" })).toBeVisible();
  const panel = await page
    .locator('[data-pane-card="dashboard"]')
    .boundingBox();
  await expect
    .poll(async () => {
      const box = await toast.locator('[data-design="toast"]').boundingBox();
      return box === null || panel === null
        ? null
        : {
            nearBottom:
              Math.abs(panel.y + panel.height - box.y - box.height - 12) <= 2,
            centre: Math.round(
              panel.x + panel.width / 2 - (box.x + box.width / 2)
            ),
          };
    })
    .toEqual({ nearBottom: true, centre: 0 });
});

for (const scheme of ["light", "dark"] as const) {
  test(`mark done screenshots ${scheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openAcme(page);
    await page.keyboard.press("e");
    const toast = page.locator("[data-sonner-toast]");
    await expect(toast).toContainText("Marked done");
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath(`done-${scheme}.png`) });
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect(toast).toBeHidden();
    await page.screenshot({ path: info.outputPath(`undo-${scheme}.png`) });
  });
}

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
