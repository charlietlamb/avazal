import { test as base, expect } from "@playwright/test";
import { sidebarLink, threadPane } from "../../../web/e2e/chat";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const ADD_CONTENT = /^Add (a bookmark|to channel)$/;
const REPLIES = /\d+ repl/;
const PROFILE = /Open .* profile/;

const PROFILE_ENDPOINT = /\/members\/[^/?]+$/;
const RETRY = /try again|retry/i;

const test = base.extend<{ desktop: Desktop }>({
  desktop: async ({ browser }, use) => {
    const desktop = await launchDesktop();
    try {
      if (process.env.E2E_DESKTOP_VISIBLE) {
        await desktop.app.evaluate(({ app, BrowserWindow, screen }) => {
          app.focus({ steal: true });
          BrowserWindow.getAllWindows()[0]?.setBounds(
            screen.getPrimaryDisplay().workArea
          );
        });
      }
      await signInDesktop(desktop, browser);
      await use(desktop);
    } finally {
      await desktop.window.screenshot({
        path: test.info().outputPath("result.png"),
      });
      await desktop.app.close();
    }
  },
  page: async ({ desktop }, use) => use(desktop.window),
});
test.beforeEach(async ({ page }) => {
  await page.goto("app://avazal/chat");
  await sidebarLink(page, "design").click();
  await expect(page.locator("[data-message]").first()).toBeVisible();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
});

test("returning to a channel preserves the reading anchor", async ({
  page,
}) => {
  const stream = page
    .locator("div.overflow-y-auto")
    .filter({ has: page.locator("[data-history-edge]") });
  await stream.evaluate((element) => {
    element.scrollTop = 0;
  });
  await expect
    .poll(() => stream.evaluate((element) => element.scrollTop))
    .toBe(0);
  await sidebarLink(page, "general").click();
  await sidebarLink(page, "design").click();
  await expect
    .poll(() => stream.evaluate((element) => element.scrollTop))
    .toBe(0);
});

test("profile and thread share one pane", async ({ page }) => {
  await page.getByRole("link").filter({ hasText: REPLIES }).first().click();
  const thread = threadPane(page);
  await expect(thread).toBeVisible();
  await thread.getByRole("link", { name: PROFILE }).first().click();
  await expect(
    page.getByRole("complementary", { name: "Profile" })
  ).toBeVisible();
  await expect(thread).toBeHidden();
});

test("create channel dismisses back to its opener", async ({ page }) => {
  const opener = page.getByRole("button", {
    name: "Add channels",
    exact: true,
  });
  await opener.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("a failed profile can recover in place", async ({ page, desktop }) => {
  await desktop.app.evaluate((_electron, pattern) => {
    const original = globalThis.fetch.bind(globalThis);
    const store = globalThis as { restoreProfile?: () => void };
    store.restoreProfile = () => {
      globalThis.fetch = original;
    };
    const endpoint = new RegExp(pattern);
    Object.assign(globalThis, {
      fetch: (...args: Parameters<typeof fetch>) =>
        endpoint.test(String(args[0]))
          ? Promise.reject(new Error("Controlled profile failure"))
          : original(...args),
    });
  }, PROFILE_ENDPOINT.source);
  await page.getByRole("link", { name: PROFILE }).first().click();
  const profile = page.getByRole("complementary", { name: "Profile" });
  await expect(profile.getByText("Couldn't load this profile")).toBeVisible({
    timeout: 20_000,
  });
  await expect(profile.locator("[aria-busy=true]")).toHaveCount(0);
  await desktop.app.evaluate(() => {
    (globalThis as { restoreProfile?: () => void }).restoreProfile?.();
  });
  await profile.getByRole("button", { name: RETRY }).click();
  await expect(profile.getByText("Couldn't load this profile")).toHaveCount(0);
});

test("an empty bookmark bar does not strand a plus beneath the tabs", async ({
  page,
}) => {
  await sidebarLink(page, "general").click();
  await page.waitForLoadState("networkidle");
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

test("the minimum desktop window keeps profile and thread actions usable", async ({
  desktop,
  page,
}) => {
  await desktop.app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(960, 600);
  });
  await page.getByRole("link", { name: PROFILE }).first().click();
  const profile = page.getByRole("complementary", { name: "Profile" });
  await expect(profile).toBeVisible();
  await profile.getByRole("button", { name: "Close profile" }).click();
  await expect(
    page.getByRole("textbox", { name: "Message #design" })
  ).toBeVisible();
  await page.getByRole("link").filter({ hasText: REPLIES }).first().click();
  const thread = threadPane(page);
  await expect(thread).toBeVisible();
  await thread.getByRole("button", { name: "Close thread" }).click();
  await expect(
    page.getByRole("textbox", { name: "Message #design" })
  ).toBeVisible();
});
