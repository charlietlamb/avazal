import { expect, test } from "@playwright/test";
import { CHAT_STATE } from "../chat";
import { settle } from "../layout-shift";
import { disconnectSlack, SLACK_CONTROL, SYNC_TIMEOUT_MS } from "../slack";
import {
  doneInSlack,
  ITEMS,
  LIST_TITLE,
  NOINDEX,
  SHOTS,
  type SharedSeed,
  seedShared,
  shot,
  THEMES,
  themed,
} from "./75-shared-seed";

let seed: SharedSeed;

const itemLink = (itemId: string) => `/o/tsk_${seed.list.id}.${itemId}`;

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(240_000);
  seed = await seedShared(browser, "sp76");
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("SP-02: a member opens an item link, marks it done in Slack and steps back to the list", async ({
  page,
}) => {
  const itemId = seed.list.itemIds[0] ?? "";
  const response = await page.goto(itemLink(itemId));
  expect(response?.headers()["x-robots-tag"]).toBe(NOINDEX);
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(crumbs.getByRole("heading", { name: ITEMS[0] })).toBeVisible();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane).toContainText(ITEMS[0], { timeout: SYNC_TIMEOUT_MS });
  await pane
    .locator('[data-design="todo-pane-title"]')
    .getByRole("button", { name: "Mark done" })
    .click();
  await expect
    .poll(() => doneInSlack(seed.list.id, itemId), {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe(true);
  await pane.getByRole("button", { name: "Close" }).click();
  await page.waitForURL(`**/o/lst_${seed.list.id}`);
  await expect(crumbs.getByRole("heading", { name: LIST_TITLE })).toBeVisible();
});

test("SP-08: an item id the list doesn't have says the link no longer works", async ({
  page,
}) => {
  await page.goto(itemLink("Rec0GONE"));
  await expect(
    page.getByRole("heading", { name: "This link no longer works" })
  ).toBeVisible();
  expect(await page.content()).not.toContain(LIST_TITLE);
});

for (const theme of THEMES) {
  test(`screenshot: shared item, ${theme}`, async ({ page }) => {
    test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
    await themed(page, theme);
    await page.goto(itemLink(seed.list.itemIds[1] ?? ""));
    await expect(
      page.getByRole("complementary", { name: "Item details" })
    ).toContainText(ITEMS[1], { timeout: SYNC_TIMEOUT_MS });
    await settle(page);
    await shot(page, `shared-item-${theme}`);
  });
}
