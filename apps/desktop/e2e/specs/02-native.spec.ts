import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const DRAFTS_URL = /folder=drafts/;
const THREAD_URL = /thread=/;
const COMPOSE_URL = /compose=/;
const APP_URL = /^app:\/\/avazal\//;

let desktop: Desktop;

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
});

test.afterEach(async () => {
  await desktop.app.close();
});

const clickMenuItem = (id: string) =>
  desktop.app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId);
    if (!item) {
      throw new Error(`menu item ${itemId} missing`);
    }
    item.click();
  }, id);

test("the native menu mirrors the keymap and runs the same commands", async () => {
  const labels = await desktop.app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()?.items.map((item) => item.label)
  );
  expect(labels).toEqual(
    expect.arrayContaining(["Edit", "View", "Go", "Thread", "Compose"])
  );
  await clickMenuItem("go.drafts");
  await expect(desktop.window).toHaveURL(DRAFTS_URL);
});

test("⌘W closes the open thread tab, not the window", async () => {
  const { window, app } = desktop;
  await window.locator("[data-thread]").first().click();
  await expect(window).toHaveURL(THREAD_URL);
  await window.keyboard.press("Meta+w");
  await expect(window).not.toHaveURL(THREAD_URL);
  expect(
    await app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length
    )
  ).toBe(1);
});

test("⌘N opens compose", async () => {
  await desktop.window.keyboard.press("Meta+n");
  await expect(desktop.window).toHaveURL(COMPOSE_URL);
});

test("external links open in the browser and never navigate the app", async () => {
  const { window: page, app, nextExternalUrl } = desktop;
  await page.evaluate(() =>
    window.open("https://example.com/from-open", "_blank")
  );
  expect(await nextExternalUrl()).toBe("https://example.com/from-open");
  await page.evaluate(() => {
    globalThis.location.href = "https://example.com/from-nav";
  });
  expect(await nextExternalUrl()).toBe("https://example.com/from-nav");
  expect(page.url()).toMatch(APP_URL);
  expect(
    await app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length
    )
  ).toBe(1);
});
