import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { demoOnly, mockOnly } from "../ledger/support/tier";

const ACME = "ask_01acmewebhookretriescharli";
const ACME_TITLE = "Can you check the Acme webhook retries before their call?";
const ACME_ROW = /Acme webhook retries/;
const CHECKOUT = "ask_01mailglobexcheckout000000";
const CHECKOUT_URL = new RegExp(CHECKOUT);
const INBOX_WITH_SELECTION = /[?&]open=/;
const INBOX_LINK = /^Inbox/;

const detail = (page: Page) => page.locator("main");
const doneButton = (page: Page) =>
  detail(page).getByRole("button", { name: "Done" });
const acmeHeading = (page: Page) =>
  detail(page).getByRole("heading", { name: ACME_TITLE });

const needsYouCount = (page: Page) =>
  page.getByRole("link", { name: INBOX_LINK }).first();

const failing = (page: Page, operations: readonly string[]) =>
  page.evaluate((fail) => {
    window.__LEDGER_FIXTURE__ = { ...window.__LEDGER_FIXTURE__, fail };
  }, operations);

mockOnly();
demoOnly();
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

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
  await expect(acmeHeading(page)).toBeVisible();
  await expect(needsYouCount(page)).toContainText("7");
};

const revisitInbox = async (page: Page) => {
  await page.getByRole("link", { name: LOG_LINK }).first().click();
  await page.getByRole("link", { name: INBOX_LINK }).first().click();
};

test("E removes the ask before the server answers, and Undo puts it back in place", async ({
  page,
}) => {
  await openAcme(page);
  const counts = needsYouCount(page);
  const row = page.getByRole("link", { name: ACME_ROW });
  const before = await rowOrder(page);
  await slowWrites(page);
  await page.keyboard.press("e");
  await expect(row).toBeHidden({ timeout: SLOW_WRITE_MS / 2 });
  await expect(acmeHeading(page)).toBeHidden({ timeout: SLOW_WRITE_MS / 2 });
  await expect(page).toHaveURL(CHECKOUT_URL, { timeout: SLOW_WRITE_MS / 2 });
  await expect(counts).toContainText("6");
  const toast = page.locator("[data-sonner-toast]");
  await expect(toast).toContainText("Marked done");
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible({ timeout: SLOW_WRITE_MS / 2 });
  await expect(counts).toContainText("7");
  expect(await rowOrder(page)).toEqual(before);
  await expect(acmeHeading(page)).toBeVisible();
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
  await expect(acmeHeading(page)).toBeVisible();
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
  await openAcme(page);
  const counts = needsYouCount(page);
  const row = page.getByRole("link", { name: ACME_ROW });
  await failing(page, ["inbox.mark"]);
  await page.keyboard.press("e");
  await expect(page.getByText("Couldn't update it")).toBeVisible();
  await expect(row).toBeVisible();
  await expect(counts).toContainText("7");
  await expect(acmeHeading(page)).toBeVisible();
  await expect(doneButton(page)).toBeEnabled();
});

test("Done clears the old message while the next detail loads", async ({
  page,
}) => {
  await openAcme(page);
  await page.evaluate((ms) => {
    window.__LEDGER_FIXTURE__ = {
      ...window.__LEDGER_FIXTURE__,
      delay: { "inbox.get": ms },
    };
  }, SLOW_WRITE_MS);
  await doneButton(page).click();
  await expect(page).toHaveURL(CHECKOUT_URL);
  await expect(acmeHeading(page)).toBeHidden({ timeout: SLOW_WRITE_MS / 2 });
  await expect(doneButton(page)).toBeHidden({ timeout: SLOW_WRITE_MS / 2 });
  await expect(doneButton(page)).toBeEnabled();
});

test("the last Done clears the pane and Z restores it", async ({ page }) => {
  await openAcme(page);
  await page.getByRole("button", { name: "Later", exact: true }).click();
  const rows = page.locator('a[href*="open=ask_"]');
  while ((await rows.count()) > 1) {
    const count = await rows.count();
    await page.keyboard.press("e");
    await expect(rows).toHaveCount(count - 1);
    await expect(doneButton(page)).toBeEnabled();
  }
  const last = rows.first();
  const href = await last.getAttribute("href");
  await page.keyboard.press("e");
  await expect(page.getByText("Nothing needs you")).toBeVisible();
  await expect(page).not.toHaveURL(INBOX_WITH_SELECTION);
  await expect(doneButton(page)).toBeHidden();
  await page.keyboard.press("z");
  await expect(last).toHaveAttribute("href", href ?? "");
  await expect(page).toHaveURL(new URL(href ?? "", page.url()).href);
  await expect(doneButton(page)).toBeEnabled();
});

test("Undo leaves a different selection in place", async ({ page }) => {
  await openAcme(page);
  await page.keyboard.press("e");
  await expect(page).toHaveURL(CHECKOUT_URL);
  await expect(doneButton(page)).toBeEnabled();
  await page.keyboard.press("j");
  await expect(page).not.toHaveURL(CHECKOUT_URL);
  const selected = page.url();
  await page.keyboard.press("z");
  await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
  await expect(page).toHaveURL(selected);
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
    await expect(page).toHaveURL(CHECKOUT_URL);
    await expect(doneButton(page)).toBeEnabled();
    await expect(acmeHeading(page)).toBeHidden();
    await page.waitForTimeout(500);
    await page.screenshot({ path: info.outputPath(`done-${scheme}.png`) });
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect(toast).toBeHidden();
    await expect(acmeHeading(page)).toBeVisible();
    await page.screenshot({ path: info.outputPath(`undo-${scheme}.png`) });
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`cleared ask explains its cause and Undo restores it in ${scheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openLedger(page, "/inbox", { cleared: ACME });
    const cleared = page
      .locator("section")
      .filter({
        has: page.getByRole("heading", { name: "Cleared today", exact: true }),
      })
      .last();
    const disclosure = cleared.getByRole("button", { name: "Cleared today" });
    const row = cleared.getByRole("link", { name: ACME_ROW });
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await expect(row).toBeHidden();
    await disclosure.click();
    await expect(disclosure).toHaveAttribute("aria-expanded", "true");
    await expect(row).toContainText("Cleared ·");
    await expect(row).toContainText("answered");
    await expect(
      row.locator("..").getByRole("img", { name: "Done" })
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`cleared-${scheme}.png`) });
    await cleared.getByRole("button", { name: "Undo" }).click();
    await expect(cleared).toBeHidden();
    await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
    await revisitInbox(page);
    await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
  });
}

test("a newly cleared selection reopens Cleared today after it was collapsed", async ({
  page,
}) => {
  await openLedger(page, `/inbox?open=${ACME}`, { cleared: ACME });
  const disclosure = page.getByRole("button", { name: "Cleared today" });
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("link", { name: ACME_ROW })).toBeHidden();
  const checkout = page.locator(`a[href*="open=${CHECKOUT}"]`);
  await checkout.click();
  await expect(page).toHaveURL(CHECKOUT_URL);
  await page.evaluate((ask) => {
    window.__LEDGER_FIXTURE__ = { ...window.__LEDGER_FIXTURE__, cleared: ask };
  }, CHECKOUT);
  await page.getByRole("button", { name: "Tune Inbox" }).click();
  const note = page.getByRole("textbox", { name: "Note" });
  await note.fill("Flag important requests.");
  await note.press("Tab");
  await page.keyboard.press("Escape");
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await expect(checkout).toContainText("Cleared ·");
  await expect(
    page.getByRole("button", { name: "Undo", exact: true })
  ).toBeVisible();
});

test("yesterday's clears leave the list at local midnight", async ({
  page,
}) => {
  await openLedger(
    page,
    "/inbox",
    { cleared: ACME },
    new Date("2026-12-09T23:58:00Z")
  );
  const cleared = page.getByRole("heading", {
    name: "Cleared today",
    exact: true,
  });
  await expect(cleared).toBeVisible();
  await page.clock.fastForward(120_000);
  await expect(cleared).toBeHidden();
});

test("Undo defers Inbox reads until queued Done settles", async ({ page }) => {
  const now = new Date("2026-12-03T10:55:00Z");
  await openLedger(page, "/inbox", { cleared: ACME }, now);
  const checkout = page.locator(`a[href*="open=${CHECKOUT}"]`);
  await checkout.click();
  await expect(doneButton(page)).toBeEnabled();

  const holdMarkMs = 60_000;
  await page.evaluate((ms) => {
    const operations: string[] = [];
    const record = (name: string) => {
      operations.push(name);
      document.documentElement.dataset.inboxOperations = operations.join(",");
    };
    window.__LEDGER_FIXTURE__ = {
      ...window.__LEDGER_FIXTURE__,
      delay: {
        get "inbox.mark"() {
          record("inbox.mark");
          return ms;
        },
        get "inbox.list"() {
          record("inbox.list");
          return 0;
        },
      },
    };
  }, holdMarkMs);
  const operations = async () =>
    ((await page.locator("html").getAttribute("data-inbox-operations")) ?? "")
      .split(",")
      .filter(Boolean);

  await page.getByRole("button", { name: "Cleared today" }).click();
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await undo.click();
  await expect.poll(operations).toEqual(["inbox.mark"]);
  await doneButton(page).click();
  await expect(checkout).toBeHidden();
  await expect(undo).toBeDisabled();
  await page.clock.fastForward(holdMarkMs);
  await expect.poll(operations).toEqual(["inbox.mark", "inbox.mark"]);
  await page.clock.fastForward(holdMarkMs);

  await expect(
    page.getByRole("heading", { name: "Cleared today" })
  ).toBeHidden();
  await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
  await expect(checkout).toBeHidden();
  expect((await operations()).slice(0, 3)).toEqual([
    "inbox.mark",
    "inbox.mark",
    "inbox.list",
  ]);
});

test("Done during an Undo refresh still restores the cleared row", async ({
  page,
}) => {
  await openLedger(page, "/inbox", { cleared: ACME });
  const checkout = page.locator(`a[href*="open=${CHECKOUT}"]`);
  await checkout.click();
  await expect(doneButton(page)).toBeEnabled();
  await page.evaluate(() => {
    window.__LEDGER_FIXTURE__ = {
      ...window.__LEDGER_FIXTURE__,
      delay: { "inbox.mark": 400, "inbox.list": 3000 },
    };
  });
  const cleared = page.getByRole("heading", {
    name: "Cleared today",
    exact: true,
  });
  await page.getByRole("button", { name: "Cleared today" }).click();
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await undo.click();
  await expect(undo).toBeDisabled();
  await expect(undo).toBeEnabled();
  await doneButton(page).click();
  await expect(checkout).toBeHidden();
  await expect(cleared).toBeHidden();
  await expect(page.getByRole("link", { name: ACME_ROW })).toBeVisible();
  await expect(checkout).toBeHidden();
});
