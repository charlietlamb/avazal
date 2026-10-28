import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const MARK_READ = /^Mark as read/;
const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const CHANNEL = "load-10k";
const NEWEST = "Bulk message 9999 about the Harbor export and pricing";
const LAST_READ = "Bulk message 9980 about the Harbor export and pricing";
const FIRST_UNREAD = "Bulk message 9981 about the Harbor export and pricing";
const UNREAD = 19;
const PAST_AUTO_READ_MS = 1500;
const JUMP_PILL = /new messages since/;

test.use({ storageState: CHAT_STATE });

const seedUnread = () =>
  execFileSync("bun", ["run", SEED_SCRIPT, "load"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  seedUnread();
});

const stream = (page: Page) => page.locator("section .overflow-y-auto").first();
const newLine = (page: Page) => stream(page).locator("[data-new-line]");
const jumpPill = (page: Page) => page.getByRole("button", { name: JUMP_PILL });
const markRead = (page: Page) => page.getByRole("button", { name: MARK_READ });

const sidebarUnread = async (link: Locator) => {
  const text = (await link.textContent()) ?? "";
  return Number(text.replace(CHANNEL, "").trim() || "0");
};

const openChannel = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, CHANNEL).click();
  await expect(message(page, NEWEST)).toBeInViewport();
};

const linesAround = (page: Page) =>
  newLine(page).evaluate((line) => [
    line.previousElementSibling?.textContent ?? "",
    line.nextElementSibling?.textContent ?? "",
  ]);

const scrollToBottom = (page: Page) =>
  stream(page).evaluate((scroller) => {
    scroller.scrollTop = scroller.scrollHeight;
  });

test("the unread divider sits above the first unread and the jump pill takes you there", async ({
  page,
}) => {
  await openChannel(page);
  const link = sidebarLink(page, CHANNEL);

  await test.step("the divider sits between the last read and first unread message", async () => {
    await expect(newLine(page)).toHaveCount(1);
    const [above, below] = await linesAround(page);
    expect(above).toContain(LAST_READ);
    expect(below).toContain(FIRST_UNREAD);
  });

  await test.step("the pill shows while the first unread is off screen", async () => {
    await expect(newLine(page)).not.toBeInViewport();
    await expect(jumpPill(page)).toHaveText(
      new RegExp(`^${UNREAD} new messages since`)
    );
    await page.waitForTimeout(PAST_AUTO_READ_MS);
    await expect(jumpPill(page)).toBeVisible();
    expect(await sidebarUnread(link), "still unread").toBe(UNREAD);
  });

  await test.step("the divider and pill survive a reload", async () => {
    await page.reload();
    await expect(message(page, NEWEST)).toBeInViewport();
    await expect(jumpPill(page)).toBeVisible();
    const [above, below] = await linesAround(page);
    expect(above).toContain(LAST_READ);
    expect(below).toContain(FIRST_UNREAD);
  });

  await test.step("the pill scrolls to the first unread and hides", async () => {
    await jumpPill(page).click();
    await expect(newLine(page)).toBeInViewport();
    await expect(message(page, FIRST_UNREAD)).toBeInViewport();
    await expect(jumpPill(page)).toBeHidden();
  });

  await test.step("reading to the bottom clears the divider and the unread count", async () => {
    await scrollToBottom(page);
    await expect(newLine(page)).toHaveCount(0);
    await expect(jumpPill(page)).toBeHidden();
    await expect.poll(() => sidebarUnread(link)).toBe(0);
  });

  await test.step("a reload after reading shows no divider and no pill", async () => {
    await page.reload();
    await expect(message(page, NEWEST)).toBeInViewport();
    await page.waitForTimeout(PAST_AUTO_READ_MS);
    await expect(newLine(page)).toHaveCount(0);
    await expect(jumpPill(page)).toBeHidden();
  });
});

test("Mark read on the pill clears the divider without scrolling", async ({
  page,
}) => {
  seedUnread();
  await openChannel(page);
  await expect(jumpPill(page)).toBeVisible();
  await markRead(page).click();
  await expect(newLine(page)).toHaveCount(0);
  await expect(jumpPill(page)).toBeHidden();
  await expect(message(page, NEWEST)).toBeInViewport();
  await expect.poll(() => sidebarUnread(sidebarLink(page, CHANNEL))).toBe(0);
  await page.reload();
  await expect(message(page, NEWEST)).toBeInViewport();
  await expect(newLine(page)).toHaveCount(0);
});
