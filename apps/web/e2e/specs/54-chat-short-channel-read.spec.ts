import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  openChat,
  prepareChat,
} from "../chat";

const CHANNEL = /^customers\b/;
const NEWEST = "Acme wants a call about overage pricing";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const stream = (page: Page) => page.locator("section .overflow-y-auto").first();
const newLine = (page: Page) => stream(page).locator("[data-new-line]");

const openChannel = async (page: Page) => {
  await chatSidebar(page).getByRole("link", { name: CHANNEL }).click();
  await expect(message(page, NEWEST)).toBeInViewport();
};

test("opening a channel too short to scroll marks its unread messages read", async ({
  page,
}) => {
  await openChat(page);
  await openChannel(page);
  await expect(newLine(page)).toBeVisible();
  const scrolls = await stream(page).evaluate(
    (scroller) => scroller.scrollHeight > scroller.clientHeight
  );
  expect(scrolls, "the channel fits without scrolling").toBe(false);
  await expect(newLine(page)).toHaveCount(0);
  await openChat(page);
  await openChannel(page);
  await expect(newLine(page)).toHaveCount(0);
  await expect(stream(page).locator("[data-read-line]")).toHaveCount(0);
});
