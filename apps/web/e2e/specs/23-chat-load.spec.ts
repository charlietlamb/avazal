import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import { expectRowsPainted } from "../paint";

const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const NEWEST = "Bulk message 9999 about the Harbor export and pricing";
const OPEN_BUDGET_MS = 2500;
const FRAME_BUDGET_MS = 50;
const HEAP_BUDGET_MB = 150;
const SCROLL_STEPS = 30;
const SCROLL_STEP_PX = 240;

interface FrameWindow {
  __frames?: number[];
}

test.use({ deviceScaleFactor: 2, storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  execFileSync("bun", ["run", SEED_SCRIPT, "load"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });
});

const heapMb = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  await session.send("HeapProfiler.collectGarbage");
  const { usedSize } = await session.send("Runtime.getHeapUsage");
  await session.detach();
  return usedSize / 1024 / 1024;
};

const recordFrames = (page: Page) =>
  page.evaluate(() => {
    const store = window as FrameWindow;
    store.__frames = [];
    let last = performance.now();
    const tick = (now: number) => {
      store.__frames?.push(now - last);
      last = now;
      if ((store.__frames?.length ?? 0) < 10_000) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });

const takeFrames = (page: Page) =>
  page.evaluate(() => (window as FrameWindow).__frames?.splice(0) ?? []);

const percentile = (values: readonly number[], rank: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    sorted[Math.min(sorted.length - 1, Math.ceil(rank * sorted.length) - 1)] ??
    0
  );
};

test("a 10k-message channel opens, paints and scrolls within budget", async ({
  page,
}, info) => {
  await openChat(page);
  const started = Date.now();
  await sidebarLink(page, "load-10k").click();
  await expect(message(page, NEWEST)).toBeInViewport();
  const openMs = Date.now() - started;
  await expectRowsPainted(page);

  const stream = page.locator("section .overflow-y-auto").first();
  await stream.hover();
  await recordFrames(page);
  for (let step = 0; step < SCROLL_STEPS; step += 1) {
    await page.mouse.wheel(0, -SCROLL_STEP_PX);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(300);
  const frames = (await takeFrames(page)).slice(1);
  await expectRowsPainted(page);
  const heap = await heapMb(page);
  const rows = await stream.getByRole("article").count();
  const p95 = percentile(frames, 0.95);
  info.annotations.push({
    type: "load",
    description: `open ${openMs}ms, rows ${rows}, frames p50 ${percentile(frames, 0.5).toFixed(1)}ms p95 ${p95.toFixed(1)}ms max ${Math.max(...frames).toFixed(1)}ms, heap ${heap.toFixed(1)}MB`,
  });
  expect(openMs, "open time").toBeLessThan(OPEN_BUDGET_MS);
  expect(p95, "p95 frame time while scrolling").toBeLessThan(FRAME_BUDGET_MS);
  expect(heap, "JS heap after opening").toBeLessThan(HEAP_BUDGET_MB);
});

test("every conversation paints its visible rows on open without scrolling", async ({
  page,
}) => {
  await openChat(page);
  const hrefs = await page
    .locator('[data-design=chat-sidebar] a[href*="conversation="]')
    .evaluateAll((links) => [
      ...new Set(links.map((link) => link.getAttribute("href") ?? "")),
    ]);
  expect(hrefs.length, "sidebar conversations").toBeGreaterThan(3);
  for (const href of hrefs) {
    await page.goto(href);
    const rows = page
      .locator("section .overflow-y-auto")
      .first()
      .getByRole("article");
    if ((await rows.count()) === 0) {
      await rows
        .first()
        .waitFor({ timeout: 5000 })
        .catch(() => undefined);
    }
    if ((await rows.count()) > 0) {
      await expectRowsPainted(page);
    }
  }
});
