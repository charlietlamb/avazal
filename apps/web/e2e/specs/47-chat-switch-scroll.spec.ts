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
import { channelScroller, distanceFromBottom } from "../stream-scroll";

const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const HISTORY = "scroll-history";
const OTHER = "general";
const NEWEST = "Scroll message 1199 about the Harbor export";
const SETTLE_MS = 1500;
const AT_BOTTOM_PX = 2;
const KEPT_PX = 40;
const READ_UP_PX = 2000;
const LATER_MS = 3 * 60_000;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  execFileSync("bun", ["run", SEED_SCRIPT, "scroll"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });
});

const bottomGaps = (scroller: Locator) =>
  scroller.evaluate(
    (element, duration) =>
      new Promise<number[]>((resolve) => {
        const gaps: number[] = [];
        const start = performance.now();
        const sample = () => {
          gaps.push(
            element.scrollHeight - element.scrollTop - element.clientHeight
          );
          if (performance.now() - start < duration) {
            requestAnimationFrame(sample);
          } else {
            resolve(gaps);
          }
        };
        requestAnimationFrame(sample);
      }),
    SETTLE_MS
  );

const expectStaysAtBottom = async (page: Page) => {
  const gaps = await bottomGaps(channelScroller(page));
  expect(
    gaps.filter((gap) => gap > AT_BOTTOM_PX),
    "frames off the bottom"
  ).toEqual([]);
};

const open = async (page: Page, name: string) => {
  await sidebarLink(page, name).click();
  await expect(
    page.getByRole("textbox", { name: `Message #${name}` })
  ).toBeVisible();
};

interface View {
  readonly offset: number;
  readonly text: string;
}

const viewOf = (scroller: Locator): Promise<View> =>
  scroller.evaluate((element) => {
    const top = element.getBoundingClientRect().top;
    const row = [...element.querySelectorAll("article")].find(
      (article) => article.getBoundingClientRect().bottom > top
    );
    return {
      offset: Math.round((row?.getBoundingClientRect().top ?? 0) - top),
      text: (row?.textContent ?? "").slice(0, 80),
    };
  });

const readUp = async (page: Page) => {
  const scroller = channelScroller(page);
  await scroller.hover();
  await expect(async () => {
    await page.mouse.wheel(0, -400);
    expect(await distanceFromBottom(scroller)).toBeGreaterThan(READ_UP_PX);
  }).toPass();
  await page.waitForTimeout(500);
  return viewOf(scroller);
};

const expectKept = async (page: Page, view: View) => {
  await page.waitForTimeout(SETTLE_MS);
  const now = await viewOf(channelScroller(page));
  expect(now.text).toBe(view.text);
  expect(Math.abs(now.offset - view.offset)).toBeLessThanOrEqual(KEPT_PX);
};

const later = (page: Page) =>
  page.evaluate((ms) => {
    const now = Date.now;
    Date.now = () => now() + ms;
  }, LATER_MS);

const stripTab = (page: Page, name: string) =>
  page
    .locator('nav[aria-label="Open tabs"] li')
    .filter({ hasText: name })
    .locator("[data-tab-link]");

test("opening a channel lands at the bottom, whatever the last channel's scroll", async ({
  page,
}) => {
  await openChat(page);
  await open(page, HISTORY);
  await expect(message(page, NEWEST)).toBeInViewport();
  await open(page, OTHER);
  await expectStaysAtBottom(page);
  await open(page, HISTORY);
  await expect(message(page, NEWEST)).toBeInViewport();
  await readUp(page);
  await open(page, OTHER);
  await expectStaysAtBottom(page);
});

test("a channel left moments ago keeps its place, and lands at the bottom when you come back later", async ({
  page,
}) => {
  await openChat(page);
  await open(page, HISTORY);
  await expect(message(page, NEWEST)).toBeInViewport();
  const view = await readUp(page);
  await open(page, OTHER);
  await open(page, HISTORY);
  await expectKept(page, view);
  await readUp(page);
  await open(page, OTHER);
  await later(page);
  await open(page, HISTORY);
  await expectStaysAtBottom(page);
  await expect(message(page, NEWEST)).toBeInViewport();
});

test("a channel kept open in another tab keeps its place however long you were away", async ({
  page,
}) => {
  await openChat(page);
  await open(page, HISTORY);
  await page.getByRole("button", { name: "New tab" }).click();
  await open(page, OTHER);
  await expect(stripTab(page, HISTORY)).toBeVisible();
  await stripTab(page, HISTORY).click();
  await expect(message(page, NEWEST)).toBeInViewport();
  const view = await readUp(page);
  await stripTab(page, OTHER).click();
  await expectStaysAtBottom(page);
  await later(page);
  await stripTab(page, HISTORY).click();
  await expectKept(page, view);
});
