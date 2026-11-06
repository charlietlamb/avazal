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
import { expectNoShift, recordShifts, syntheticClick } from "../layout-shift";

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
const readLine = (page: Page) => stream(page).locator("[data-read-line]");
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
  newLine(page).evaluate((line) => {
    const row = line.closest("[data-index]") ?? line;
    return [
      row.previousElementSibling?.textContent ?? "",
      row.nextElementSibling?.textContent ?? "",
    ];
  });

const rowUnderTopEdge = (page: Page) =>
  stream(page).evaluate((scroller) => {
    const pane = scroller.parentElement?.getBoundingClientRect();
    if (pane === undefined) {
      return false;
    }
    const hit = scroller.ownerDocument.elementFromPoint(
      pane.left + pane.width / 2,
      pane.top + 4
    );
    return hit?.closest("[data-index]") != null;
  });

const scrollToBottom = (page: Page) =>
  stream(page).evaluate((scroller) => {
    scroller.scrollTop = scroller.scrollHeight;
  });

test("the unread divider sits above the first unread and the jump pill takes you there", async ({
  page,
}) => {
  await recordShifts(page);
  await openChannel(page);
  const link = sidebarLink(page, CHANNEL);

  await test.step("the pill shows while the first unread is off screen", async () => {
    await expect(message(page, NEWEST)).toBeInViewport();
    await expect(jumpPill(page)).toHaveText(
      new RegExp(`^${UNREAD} new messages since`)
    );
    await page.waitForTimeout(PAST_AUTO_READ_MS);
    await expect(jumpPill(page)).toBeVisible();
    expect(await sidebarUnread(link), "still unread").toBe(UNREAD);
  });

  await test.step("the pill survives a reload", async () => {
    await page.reload();
    await expect(message(page, NEWEST)).toBeInViewport();
    await expect(jumpPill(page)).toBeVisible();
  });

  await test.step("the pill scrolls to the divider between the last read and first unread message", async () => {
    await expectNoShift(page, "jumping to the New line", async () => {
      await jumpPill(page).click();
      await expect(newLine(page)).toBeInViewport();
      await expect(message(page, FIRST_UNREAD)).toBeInViewport();
      await expect(jumpPill(page)).toBeHidden();
    });
    const [above, below] = await linesAround(page);
    expect(above).toContain(LAST_READ);
    expect(below).toContain(FIRST_UNREAD);
  });

  await test.step("reading to the bottom clears the divider and the unread count", async () => {
    await scrollToBottom(page);
    await expectNoShift(page, "clearing the New line", async () => {
      await expect(newLine(page)).toHaveCount(0);
      await expect.poll(() => sidebarUnread(link)).toBe(0);
    });
    await expect(readLine(page)).toBeVisible();
    await expect(jumpPill(page)).toBeHidden();
  });

  await test.step("a reload after reading shows no divider and no pill", async () => {
    await page.reload();
    await expect(message(page, NEWEST)).toBeInViewport();
    await page.waitForTimeout(PAST_AUTO_READ_MS);
    await expect(newLine(page)).toHaveCount(0);
    await expect(readLine(page)).toHaveCount(0);
    await expect(jumpPill(page)).toBeHidden();
  });
});

test("Mark read on the pill clears the divider without scrolling", async ({
  page,
}) => {
  seedUnread();
  await recordShifts(page);
  await openChannel(page);
  await expect(jumpPill(page)).toBeVisible();
  await expectNoShift(page, "Mark as read", async () => {
    await syntheticClick(markRead(page));
    await expect(newLine(page)).toHaveCount(0);
    await expect(jumpPill(page)).toBeHidden();
  });
  await expect(message(page, NEWEST)).toBeInViewport();
  await expect
    .poll(() => rowUnderTopEdge(page), {
      message: "messages reach the top edge once the pill hides",
    })
    .toBe(true);
  await page.screenshot({ path: test.info().outputPath("pill-hidden.png") });
  await expect.poll(() => sidebarUnread(sidebarLink(page, CHANNEL))).toBe(0);
  await page.reload();
  await expect(message(page, NEWEST)).toBeInViewport();
  await expect(newLine(page)).toHaveCount(0);
  await expect(readLine(page)).toHaveCount(0);
});
