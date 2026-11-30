import { expect, type Page, test } from "@playwright/test";
import { openChat, sidebarLink } from "../chat";

const OUTAGE = /Can.t reach Avazal/;
const OFFLINE = /You.re offline/;
const API = "**/v1/**";

const recordToasts = (page: Page) =>
  page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seenToasts: seen });
    new MutationObserver(() => {
      const text = document.body?.innerText ?? "";
      for (const title of ["reach Avazal", "re offline"]) {
        if (text.includes(title) && !seen.includes(title)) {
          seen.push(title);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });

const seenToasts = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { seenToasts: string[] }).seenToasts
  );

const serverDown = (page: Page) =>
  page.route(API, (route) =>
    route.fulfill({
      status: 503,
      contentType: "text/plain",
      body: "upstream connect error",
    })
  );

const browse = async (page: Page) => {
  for (const name of ["design", "general"]) {
    await sidebarLink(page, name).click();
  }
};

test.beforeEach(async ({ page }) => {
  await recordToasts(page);
  await openChat(page);
});

test("a brief 503 burst recovers without any toast", async ({ page }) => {
  await serverDown(page);
  await browse(page);
  await page.waitForTimeout(2000);
  await page.unrouteAll({ behavior: "wait" });
  await browse(page);
  await page.waitForTimeout(12_000);
  expect(await seenToasts(page)).toEqual([]);
});

test("a sustained outage shows one toast that clears on recovery", async ({
  page,
}, info) => {
  await serverDown(page);
  await browse(page);
  const toast = page.getByText(OUTAGE);
  await expect(toast).toHaveCount(0, { timeout: 8000 });
  await expect(toast).toHaveCount(1, { timeout: 25_000 });
  await page.screenshot({ path: info.outputPath("server-down.png") });
  await page.unrouteAll({ behavior: "wait" });
  await expect(toast).toHaveCount(0, { timeout: 35_000 });
  await page.screenshot({ path: info.outputPath("recovered.png") });
});

test("an offline device says it's offline, then clears when back", async ({
  page,
}, info) => {
  await page.context().setOffline(true);
  await browse(page);
  const toast = page.getByText(OFFLINE);
  await expect(toast).toHaveCount(1, { timeout: 25_000 });
  await expect(page.getByText(OUTAGE)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("offline.png") });
  await page.context().setOffline(false);
  await expect(toast).toHaveCount(0, { timeout: 10_000 });
});
