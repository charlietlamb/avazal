import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE } from "../chat";
import { layoutScore, recordShifts, settle, takeShifts } from "../layout-shift";
import {
  disconnectSlack,
  disconnectSlackOf,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
} from "../slack";
import {
  doneInSlack,
  hostList,
  ITEMS,
  LIST_TITLE,
  listOf,
  NOINDEX,
  ROW,
  resolved,
  type SeededList,
  SHOTS,
  type SharedSeed,
  seedShared,
  shot,
  THEMES,
  teammate,
  themed,
} from "./75-shared-seed";

const BIG_ROWS = 2000;
const FIRST_ROW_MS = 1000;
const BIG_READ_MS = 15_000;
const MOUNTED_ROWS = 200;
const TICK_MS = 10_000;
const CONSENT = "Let Avazal edit Slack lists as you.";
const LIST_LINK = /conversation=.*panel=list/;
const COMPLETED_TAB = /^Completed/;
const ALL_TAB = /^All items/;
const LIST_UPDATE = "slackLists.items.update";
const SNAPSHOT_MS = 150_000;

const updatesBy = async (userId: string) =>
  (
    await slackControl<
      readonly { readonly method: string; readonly tokenUserId?: string }[]
    >("/requests")
  ).filter((call) => call.method === LIST_UPDATE && call.tokenUserId === userId)
    .length;
const WEB_MODE = process.env.E2E_WEB_MODE ?? "dev";

let seed: SharedSeed;
let big: SeededList = { id: "", itemIds: [] };

const DATA_ROW = `${ROW}:not([data-row^="placeholder-"])`;

const rowOf = (page: Page, title: string) =>
  page.locator(ROW).filter({ hasText: title });

const markFirstRow = (page: Page) =>
  page.addInitScript((selector) => {
    new MutationObserver((_, observer) => {
      if (document.querySelector(selector) !== null) {
        observer.disconnect();
        document.documentElement.dataset.firstRow = String(performance.now());
      }
    }).observe(document, { childList: true, subtree: true });
  }, DATA_ROW);

const mountedRows = (page: Page) => page.locator(ROW).count();

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(420_000);
  seed = await seedShared(browser, "sp75", async () => {
    big = await listOf(
      "Backlog",
      Array.from(
        { length: BIG_ROWS },
        (_, index) => `Backlog item ${index + 1}`
      )
    );
    await hostList(
      "C0SP75BIG",
      "sp75-backlog",
      "public_channel",
      big,
      "Backlog"
    );
  });
  const owner = await browser.newContext({ storageState: CHAT_STATE });
  const ownerPage = await owner.newPage();
  await expect
    .poll(
      async () => {
        const { body } = await resolved(
          ownerPage,
          `tsk_${big.id}.${big.itemIds.at(-1)}`
        );
        return (JSON.parse(body) as { readonly _tag?: string })._tag;
      },
      { timeout: SNAPSHOT_MS, intervals: [2000] }
    )
    .toBe("Item");
  await owner.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("SP-02 SP-19 P0: a member opens the list link and ticks an item into Slack within 10 seconds", async ({
  page,
}) => {
  const started = Date.now();
  const response = await page.goto(`/o/lst_${seed.list.id}`);
  expect(response?.headers()["x-robots-tag"]).toBe(NOINDEX);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    NOINDEX
  );
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(crumbs.getByRole("heading", { name: LIST_TITLE })).toBeVisible();
  await expect(crumbs).toContainText("sp75-team");
  await expect(
    page.getByRole("link", { name: "Open in Avazal" })
  ).toHaveAttribute("href", LIST_LINK);
  await expect(page.locator("[data-design=sidebar]")).toHaveCount(0);
  const ticked = rowOf(page, ITEMS[0]);
  await ticked.getByRole("button", { name: "Mark done" }).click();
  await expect(ticked).toHaveAttribute("data-done", "");
  await expect
    .poll(() => doneInSlack(seed.list.id, seed.list.itemIds[0] ?? ""), {
      timeout: TICK_MS,
    })
    .toBe(true);
  expect(Date.now() - started).toBeLessThan(TICK_MS);
  await page.getByRole("tab", { name: COMPLETED_TAB }).click();
  await expect(rowOf(page, ITEMS[0])).toHaveAttribute("data-done", "");
});

test("SP-16: a teammate without a Slack token is asked once, then the held edit lands in Slack", async ({
  browser,
}) => {
  const { page } = await teammate(browser, "sp16");
  await page.goto(`/o/lst_${seed.list.id}`);
  const row = rowOf(page, ITEMS[1]);
  await expect(row).toBeVisible({ timeout: SYNC_TIMEOUT_MS });

  await row.getByRole("button", { name: "Mark done" }).click();
  const dialog = page.getByRole("dialog", { name: CONSENT });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("then the item is marked done");
  await dialog.getByRole("button", { name: "Not now" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row).not.toHaveAttribute("data-done");
  expect(await doneInSlack(seed.list.id, seed.list.itemIds[1] ?? "")).toBe(
    false
  );

  await row.getByRole("button", { name: "Mark done" }).click();
  await slackControl("/consent-as", { user: SLACK.bob });
  await slackControl("/rate-limit", {
    method: LIST_UPDATE,
    seconds: 11,
    calls: 1,
  });
  await dialog.getByRole("button", { name: "Continue with Slack" }).click();
  await page.waitForURL(`**/o/lst_${seed.list.id}`, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect
    .poll(() => doneInSlack(seed.list.id, seed.list.itemIds[1] ?? ""), {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe(true);
  await expect(rowOf(page, ITEMS[1])).toHaveCount(0, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await page.getByRole("tab", { name: COMPLETED_TAB }).click();
  await expect(rowOf(page, ITEMS[1])).toHaveAttribute("data-done", "");
  expect(await updatesBy(SLACK.bob)).toBe(2);
  await disconnectSlackOf(page);
  await page.context().close();
});

for (const theme of THEMES) {
  test(`screenshot: shared list, ${theme}`, async ({ page }) => {
    test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
    await themed(page, theme);
    await page.goto(`/o/lst_${seed.list.id}`);
    const all = page.getByRole("tab", { name: ALL_TAB });
    await expect(async () => {
      await all.click();
      await expect(rowOf(page, ITEMS[1])).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: SYNC_TIMEOUT_MS });
    await settle(page);
    await shot(page, `shared-list-${theme}`);
  });
}

test("SP-20: a 2,000-row list paints its first row within a second, never shifts and stays windowed", async ({
  page,
}, info) => {
  await recordShifts(page);
  await markFirstRow(page);
  await page.goto(`/o/lst_${big.id}`);
  await expect(page.locator(DATA_ROW).first()).toBeVisible({
    timeout: BIG_READ_MS,
  });
  const painted = Number(
    await page.locator("html").getAttribute("data-first-row")
  );
  info.annotations.push({
    type: "first row",
    description: `${Math.round(painted)} ms (${WEB_MODE})`,
  });
  expect(painted).toBeGreaterThan(0);
  if (WEB_MODE === "production") {
    expect(painted).toBeLessThan(FIRST_ROW_MS);
  }
  await settle(page);
  const loaded = await takeShifts(page);
  expect(layoutScore(loaded)).toBe(0);
  const scroller = page.locator('[data-design="todo-scroll"] > table').first();
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    await scroller.evaluate((element, at) => {
      element.scrollTop = element.scrollHeight * at;
    }, fraction);
    await settle(page);
    expect(await mountedRows(page)).toBeLessThanOrEqual(MOUNTED_ROWS);
  }
  await expect(
    page.locator(ROW).getByText("Backlog item 1", { exact: true })
  ).toHaveCount(0);
  await expect(page.locator(DATA_ROW).last()).toBeVisible();
});
