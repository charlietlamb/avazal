import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE } from "../chat";
import { settle } from "../layout-shift";
import { disconnectSlack, SLACK_CONTROL, SYNC_TIMEOUT_MS } from "../slack";
import {
  ITEMS,
  ROW,
  SHOTS,
  type SharedSeed,
  seedShared,
  shot,
  THEMES,
  themed,
} from "./75-shared-seed";

const PRESENCE = {
  viewers: [
    { name: "Lena Park", image: null },
    { name: "Maya Reed", image: null },
  ],
};
const FROM_LINK = /from=lst_/;
const ALL_TAB = /^All items/;
const RESOLVE = /\/v1\/shared\/objects\/lst_[^/]+$/;
const EVENTS = /\/v1\/shared\/objects\/lst_[^/]+\/events$/;
const MARK = /^Mark/;

let seed: SharedSeed;

type Viewer =
  | { readonly _tag: "Guest"; readonly teamName: string }
  | { readonly _tag: "Link" };

const asViewer = async (page: Page, viewer: Viewer, extra = {}) => {
  await page.route(RESOLVE, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, viewer, ...extra } });
  });
  await page.route(EVENTS, (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: `event: presence\ndata: ${JSON.stringify(PRESENCE)}\n\n`,
    })
  );
};

const open = async (page: Page) => {
  await page.goto(`/o/lst_${seed.list.id}`);
  const all = page.getByRole("tab", { name: ALL_TAB });
  await expect(async () => {
    await all.click();
    await expect(page.locator(ROW).filter({ hasText: ITEMS[1] })).toBeVisible({
      timeout: 2000,
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await settle(page);
};

const GUEST: Viewer = { _tag: "Guest", teamName: "Mintlify" };
const LINK: Viewer = { _tag: "Link" };
const LINK_EXTRA = { sharerName: "Charlie Lamb" };

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(240_000);
  seed = await seedShared(browser, "sp79");
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("a member sees no partner chip, link bar or footer", async ({ page }) => {
  await page.goto(`/o/lst_${seed.list.id}`);
  await expect(page.getByRole("link", { name: "Open in Avazal" })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(page.getByText("Shared with")).toHaveCount(0);
  await expect(page.locator('[data-design="shared-link-bar"]')).toHaveCount(0);
  await expect(page.locator('[data-design="shared-pull-line"]')).toHaveCount(0);
});

test("a Slack Connect guest gets the full page, the partner chip, presence and the footer", async ({
  page,
}) => {
  await asViewer(page, GUEST);
  await open(page);
  await expect(page.getByText("Shared with Mintlify")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Viewing now: Lena Park, Maya Reed" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open in Avazal" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "New item" }).first()
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Mark done" }).first()
  ).toBeEnabled();
  const pull = page.locator('[data-design="shared-pull-line"]');
  await expect(pull).toContainText("Made with Avazal");
  await expect(
    pull.getByRole("link", { name: "Request access" })
  ).toHaveAttribute("href", FROM_LINK);
});

test("an Anyone-with-the-link visitor reads the list but cannot add or change anything", async ({
  page,
}) => {
  await asViewer(page, LINK, LINK_EXTRA);
  await open(page);
  const bar = page.locator('[data-design="shared-link-bar"]');
  await expect(bar).toContainText("Anyone with the link can view");
  await expect(bar).toContainText("Shared by Charlie Lamb");
  await expect(
    bar.getByRole("button", { name: "Continue with Slack to edit" })
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Open in Avazal" })).toHaveCount(
    0
  );
  await expect(page.getByRole("button", { name: "New item" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: ALL_TAB })).toBeVisible();
  for (const box of await page.getByRole("button", { name: MARK }).all()) {
    await expect(box).toBeDisabled();
  }
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('[data-design="shared-pull-line"]')).toBeVisible();
});

for (const theme of THEMES) {
  test(`screenshot: shared guest, ${theme}`, async ({ page }) => {
    test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
    await themed(page, theme);
    await asViewer(page, GUEST);
    await open(page);
    await shot(page, `shared-guest-${theme}`);
  });

  test(`screenshot: shared link, ${theme}`, async ({ page }) => {
    test.skip(SHOTS === undefined, "set SHARED_PAGES_SHOTS=<dir> to capture");
    await themed(page, theme);
    await asViewer(page, LINK, LINK_EXTRA);
    await open(page);
    await shot(page, `shared-link-${theme}`);
  });
}
