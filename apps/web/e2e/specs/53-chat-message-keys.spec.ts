import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import { channelScroller } from "../stream-scroll";

const MAX_STEPS = 40;
const MIN_STEPS = 3;
const SENT = 12;

test.use({
  storageState: CHAT_STATE,
  viewport: { width: 1280, height: 560 },
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const selected = (page: Page) => page.locator("article:has([data-hover-bar])");

const selectedId = (page: Page) => selected(page).getAttribute("data-message");

const confirmedMessage = (page: Page, text: string) =>
  message(page, text).and(page.locator("[data-message]"));

const expectInView = async (page: Page) => {
  const view = await channelScroller(page).boundingBox();
  const row = await selected(page).boundingBox();
  if (view === null || row === null) {
    throw new Error("no selected row in the stream");
  }
  const bottom = view.y + view.height;
  expect(row.y).toBeGreaterThanOrEqual(view.y);
  expect(row.y + Math.min(row.height, bottom - view.y)).toBeLessThanOrEqual(
    bottom + 1
  );
};

const walk = async (page: Page, key: "j" | "k") => {
  let steps = 0;
  for (; steps < MAX_STEPS; steps += 1) {
    const before = await selectedId(page);
    await page.keyboard.press(key);
    await expect(selected(page)).toHaveCount(1);
    await expectInView(page);
    if ((await selectedId(page)) === before) {
      break;
    }
  }
  return steps;
};

test("Escape leaves the message box, then J and K step through messages in view", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  const box = composer(page, "Message #general");
  const stamp = Date.now();
  for (let index = 0; index < SENT; index += 1) {
    const text = `step-${stamp}-${index}`;
    await box.click();
    await page.keyboard.insertText(text);
    await box.press("Enter");
    await expect(confirmedMessage(page, text)).toBeVisible();
  }
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("k");
  await expect(selected(page)).toHaveCount(1);
  await expectInView(page);
  const newest = await selectedId(page);
  const scroller = channelScroller(page);
  const top = await scroller.evaluate((element) => element.scrollTop);
  const up = await walk(page, "k");
  expect(up).toBeGreaterThanOrEqual(MIN_STEPS);
  expect(await scroller.evaluate((element) => element.scrollTop)).toBeLessThan(
    top
  );
  await page.screenshot({ path: test.info().outputPath("stepped-up.png") });
  await walk(page, "j");
  await expect(selected(page)).toHaveAttribute("data-message", newest ?? "");
  await page.screenshot({ path: test.info().outputPath("stepped-down.png") });
});

test("T opens the selected message's thread with the reply box focused", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  const box = composer(page, "Message #general");
  const text = `thread-key-${Date.now()}`;
  await box.click();
  await page.keyboard.insertText(text);
  await box.press("Enter");
  await expect(confirmedMessage(page, text)).toBeVisible();
  await page.mouse.move(0, 0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("k");
  await expect(selected(page)).toHaveCount(1);
  await page.keyboard.press("t");
  const reply = composer(page, "Reply…");
  await expect(reply).toBeFocused();
  await page.keyboard.insertText("typed");
  await expect(reply).toHaveText("typed");
  await page.screenshot({ path: test.info().outputPath("thread-focused.png") });
});

test("⌘I jumps to the message box and leaves it again", async ({ page }) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  const box = composer(page, "Message #general");
  await expect(box).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(box).not.toBeFocused();
  await page.keyboard.press("ControlOrMeta+i");
  await expect(box).toBeFocused();
  await page.keyboard.insertText("jump");
  await expect(box).toHaveText("jump");
  await page.screenshot({ path: test.info().outputPath("jumped-in.png") });
  await page.keyboard.press("ControlOrMeta+i");
  await expect(box).not.toBeFocused();
});
