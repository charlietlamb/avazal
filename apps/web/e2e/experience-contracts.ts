import { expect, type Page } from "@playwright/test";
import { sidebarLink, threadPane } from "./chat";

export const ADD_CONTENT = /^Add (a bookmark|to channel)$/;
export const REPLIES = /\d+ repl/;
export const PROFILE = /Open .* profile/;
export const PROFILE_ENDPOINT = /\/members\/[^/?]+$/;
export const RETRY = /try again|retry/i;

export const openDesignChannel = async (page: Page) => {
  await sidebarLink(page, "design").click();
  await expect(page.locator("[data-message]").first()).toBeVisible();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
};

export const readingAnchorIsPreserved = async (page: Page) => {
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
};

export const profileAndThreadShareOnePane = async (page: Page) => {
  await page.getByRole("link").filter({ hasText: REPLIES }).first().click();
  const thread = threadPane(page);
  await expect(thread).toBeVisible();
  await thread.getByRole("link", { name: PROFILE }).first().click();
  await expect(
    page.getByRole("complementary", { name: "Profile" })
  ).toBeVisible();
  await expect(thread).toBeHidden();
};

export const createChannelReturnsToOpener = async (page: Page) => {
  const opener = page.getByRole("button", {
    name: "Add channels",
    exact: true,
  });
  await opener.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();
};
