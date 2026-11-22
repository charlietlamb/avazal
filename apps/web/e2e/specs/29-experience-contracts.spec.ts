import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  openChat,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";
import {
  ADD_CONTENT,
  createChannelReturnsToOpener,
  openDesignChannel,
  PROFILE,
  PROFILE_ENDPOINT,
  profileAndThreadShareOnePane,
  REPLIES,
  RETRY,
  readingAnchorIsPreserved,
} from "../experience-contracts";

const DEVICE_CACHE = "avazal-device-cache";

const failUntilRetried = async (page: Page, match: (url: URL) => boolean) => {
  let failing = true;
  let release: () => void = () => undefined;
  const retried = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(match, async (route) => {
    if (failing) {
      await route.abort();
      return;
    }
    await retried;
    await route.continue();
  });
  return async (retry: Locator) => {
    failing = false;
    await retry.click();
    release();
  };
};

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});
test.beforeEach(async ({ page }) => {
  await openChat(page);
  await openDesignChannel(page);
});

test("returning to a channel preserves the reading anchor", ({ page }) =>
  readingAnchorIsPreserved(page));

test("profile and thread share one pane", ({ page }) =>
  profileAndThreadShareOnePane(page));

test("create channel dismisses back to its opener", ({ page }) =>
  createChannelReturnsToOpener(page));

test("a failed profile can recover in place", async ({ page }) => {
  const endpoint = PROFILE_ENDPOINT;
  await page.route(endpoint, (route) => route.abort());
  await page.getByRole("link", { name: PROFILE }).first().click();
  const profile = page.getByRole("complementary", { name: "Profile" });
  await expect(profile.getByText("Couldn't load this profile")).toBeVisible({
    timeout: 20_000,
  });
  await expect(profile.locator("[aria-busy=true]")).toHaveCount(0);
  await page.unroute(endpoint);
  await profile.getByRole("button", { name: RETRY }).click();
  await expect(profile.getByText("Couldn't load this profile")).toHaveCount(0);
});

test("an empty bookmark bar does not strand a plus beneath the tabs", async ({
  page,
}) => {
  await sidebarLink(page, "general").click();
  await expect(composer(page, "Message #general")).toBeVisible();
  const add = page.getByRole("button", { name: ADD_CONTENT });
  const tabs = page.getByRole("navigation", { name: "Conversation tabs" });
  await expect(add).toBeVisible();
  const tabBox = await tabs.boundingBox();
  const addBox = await add.boundingBox();
  expect(tabBox).not.toBeNull();
  expect(addBox).not.toBeNull();
  if (!(tabBox && addBox)) {
    throw new Error("Tab controls have no layout");
  }
  expect(addBox.y).toBeGreaterThanOrEqual(tabBox.y);
  expect(addBox.y + addBox.height).toBeLessThanOrEqual(
    tabBox.y + tabBox.height
  );
});

test("saving or cancelling a bookmark closes only the dialog", async ({
  page,
}) => {
  await sidebarLink(page, "general").click();
  await expect(composer(page, "Message #general")).toBeVisible();
  const openDialog = async () => {
    const add = page.getByRole("button", { name: ADD_CONTENT });
    const label = await add.getAttribute("aria-label");
    await add.click();
    if (label === "Add to channel") {
      await page.getByRole("menuitem", { name: "Add a bookmark" }).click();
    }
    const dialog = page.getByRole("dialog", { name: "Add a bookmark" });
    await expect(dialog).toBeVisible();
    return dialog;
  };
  const cancelled = await openDialog();
  await cancelled.getByRole("button", { name: "Cancel" }).click();
  await expect(cancelled).toHaveCount(0);
  const saved = await openDialog();
  await saved.getByLabel("Link").fill("https://example.com/runbook");
  await saved.getByLabel("Name").fill("Runbook");
  await saved.getByRole("button", { name: "Add" }).click();
  await expect(saved).toHaveCount(0);
  await expect(composer(page, "Message #general")).toBeVisible();
});

test("conversation and thread failures can recover without leaving the view", async ({
  page,
}) => {
  const messages = (url: URL) =>
    (url.pathname.includes("/conversations/") &&
      url.pathname.endsWith("/messages")) ||
    url.pathname.endsWith("/pages");
  const replies = (url: URL) =>
    url.pathname.endsWith("/replies") ||
    (url.pathname.startsWith("/v1/chat/workspaces/") &&
      url.pathname.endsWith("/threads"));
  const retryMessages = await failUntilRetried(page, messages);
  const retryReplies = await failUntilRetried(page, replies);
  await page.addInitScript(
    (name) => indexedDB.deleteDatabase(name),
    DEVICE_CACHE
  );
  await page.reload();
  const main = page.getByRole("main");
  await expect(main.getByText("Couldn't load messages")).toBeVisible({
    timeout: 20_000,
  });
  await retryMessages(main.getByRole("button", { name: RETRY }));
  await expect(page.locator("[data-message]").first()).toBeVisible();
  await page.getByRole("link").filter({ hasText: REPLIES }).first().click();
  const thread = threadPane(page);
  await expect(thread.getByText("Couldn't load this thread")).toBeVisible({
    timeout: 20_000,
  });
  await retryReplies(thread.getByRole("button", { name: RETRY }));
  await expect(thread.getByText("Couldn't load this thread")).toHaveCount(0);
  await expect(
    thread.getByRole("link", { name: PROFILE }).first()
  ).toBeVisible();
});

test("profile contact details remain reachable in a short window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 650 });
  await sidebarLink(page, "general").click();
  await page
    .getByRole("link", { name: "Open Tom Becker's profile" })
    .first()
    .click();
  const profile = page.getByRole("complementary", { name: "Profile" });
  const copy = profile.getByRole("button", { name: "Copy Email", exact: true });
  await copy.scrollIntoViewIfNeeded();
  await expect(copy).toBeInViewport();
  await expect(
    profile.getByRole("button", { name: "Close profile" })
  ).toBeInViewport();
  expect(
    await profile.evaluate(
      (element) => element.scrollWidth <= element.clientWidth
    )
  ).toBe(true);
});

test("loading a profile preserves the existing content nodes", async ({
  page,
}) => {
  let release: () => void = () => undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(PROFILE_ENDPOINT, async (route) => {
    await pending;
    await route.continue();
  });
  await page.getByRole("link", { name: PROFILE }).first().click();
  const profile = page.getByRole("complementary", { name: "Profile" });
  await expect(profile.locator("[aria-busy=true]")).toBeVisible();
  const photo = await profile
    .locator("[data-skeleton]")
    .locator(":scope > *")
    .first()
    .elementHandle();
  release();
  await expect(profile.locator("[aria-busy=true]")).toHaveCount(0);
  expect(photo).not.toBeNull();
  expect(await photo?.evaluate((element) => element.isConnected)).toBe(true);
});

for (const width of [960, 800]) {
  test(`profile and thread remain usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await page.getByRole("link", { name: PROFILE }).first().click();
    const profile = page.getByRole("complementary", { name: "Profile" });
    await expect(profile).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Message #design" })
    ).toBeHidden();
    await profile.getByRole("button", { name: "Close profile" }).click();
    await expect(
      page.getByRole("textbox", { name: "Message #design" })
    ).toBeVisible();
    await page.getByRole("link").filter({ hasText: REPLIES }).first().click();
    const thread = threadPane(page);
    await expect(thread).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Message #design" })
    ).toBeHidden();
    await thread.getByRole("button", { name: "Close pane" }).click();
    await expect(
      page.getByRole("textbox", { name: "Message #design" })
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);
  });
}

test("a cold conversation keeps the composer still without inventing message rows", async ({
  page,
}) => {
  let release: () => void = () => undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname.endsWith("/messages"),
    async (route) => {
      await pending;
      await route.continue();
    }
  );
  await page.reload();
  const loading = page.getByRole("status", { name: "Loading messages" });
  await expect(loading).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  const composer = page.getByRole("textbox", { name: "Message #design" });
  const before = await composer.boundingBox();
  release();
  await expect(loading).toHaveCount(0);
  await expect(page.getByRole("article").first()).toBeVisible();
  expect(await composer.boundingBox()).toEqual(before);
});
