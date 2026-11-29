import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const STAMP = Date.now();
const BOX = "Message #general";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const openGeneral = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  await expect(composer(page, BOX)).toBeVisible();
};

const send = async (page: Page, text: string) => {
  const box = composer(page, BOX);
  await box.click();
  await page.keyboard.insertText(text);
  await box.press("Enter");
};

const shownOnce = (page: Page, text: string) =>
  expect(page.getByRole("article").filter({ hasText: text })).toHaveCount(1, {
    timeout: 20_000,
  });

test("two sessions see every message exactly once, live and after reopening", async ({
  browser,
  page: writer,
}) => {
  test.setTimeout(180_000);
  const readerContext = await browser.newContext({ storageState: CHAT_STATE });
  const reader = await readerContext.newPage();
  await openGeneral(writer);
  await openGeneral(reader);
  const first = `Two tabs first ${STAMP}`;
  await send(writer, first);
  await shownOnce(writer, first);
  await shownOnce(reader, first);
  await reader.close();
  const second = `Two tabs second ${STAMP}`;
  await send(writer, second);
  await shownOnce(writer, second);
  const reopened = await readerContext.newPage();
  await openGeneral(reopened);
  await shownOnce(reopened, first);
  await shownOnce(reopened, second);
  await writer.reload();
  await shownOnce(writer, first);
  await shownOnce(writer, second);
  await readerContext.close();
});
