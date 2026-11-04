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
const PAGED_ROWS = 500;
const PAGE_WAIT_MS = 15_000;
const DRIFT_TOLERANCE_PX = 1;
const BULK_INDEX = /Bulk message (\d+)/;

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

interface PageBack {
  readonly before: number;
  readonly drift: number;
  readonly oldest: number;
}

const pageBack = (stream: Locator) =>
  stream.evaluate(
    async (
      scroller: HTMLElement,
      { pattern, waitMs }: { pattern: string; waitMs: number }
    ): Promise<PageBack> => {
      const bulk = new RegExp(pattern);
      const articles = () => [...scroller.querySelectorAll("article")];
      const indexOf = (article: Element) =>
        Number(
          bulk.exec(article.textContent ?? "")?.[1] ?? Number.POSITIVE_INFINITY
        );
      const oldestShown = () => Math.min(...articles().map(indexOf));
      const frame = () =>
        new Promise((resolve) => requestAnimationFrame(resolve));
      scroller.scrollTop = 0;
      await frame();
      const before = oldestShown();
      const edge = scroller.getBoundingClientRect().top;
      const anchor = articles().find(
        (article) => article.getBoundingClientRect().bottom > edge
      );
      const content = scroller.firstElementChild;
      if (anchor === undefined || content === null) {
        return { before, drift: Number.POSITIVE_INFINITY, oldest: before };
      }
      const anchorIndex = indexOf(anchor);
      const anchorTop = () =>
        articles()
          .find((article) => indexOf(article) === anchorIndex)
          ?.getBoundingClientRect().top;
      const start = anchorTop() ?? 0;
      let drift = 0;
      const sample = () => {
        const top = anchorTop();
        drift =
          top === undefined ? drift : Math.max(drift, Math.abs(top - start));
      };
      const observer = new ResizeObserver(sample);
      observer.observe(content);
      const deadline = performance.now() + waitMs;
      while (oldestShown() >= before && performance.now() < deadline) {
        await frame();
      }
      await frame();
      await frame();
      observer.disconnect();
      sample();
      return { before, drift, oldest: oldestShown() };
    },
    { pattern: BULK_INDEX.source, waitMs: PAGE_WAIT_MS }
  );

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
  test.setTimeout(120_000);
  await openChat(page);
  const links = page.locator(
    '[data-design=chat-sidebar] a[href*="conversation="]'
  );
  await expect(links.first()).toBeVisible();
  const hrefs = await links.evaluateAll((links) => [
    ...new Set(links.map((link) => link.getAttribute("href") ?? "")),
  ]);
  expect(hrefs.length, "sidebar conversations").toBeGreaterThan(3);
  for (const href of hrefs) {
    await page.goto(href);
    const rows = page
      .locator("section .overflow-y-auto")
      .first()
      .getByRole("article");
    await expect(page.locator("[data-history-edge]")).toBeVisible();
    if ((await rows.count()) > 0) {
      await expectRowsPainted(page);
    }
  }
});

test("scrolling back through the 10k channel pages in history and holds the reading position", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  await openChat(page);
  await sidebarLink(page, "load-10k").click();
  await expect(message(page, NEWEST)).toBeInViewport();
  const stream = page.locator("section .overflow-y-auto").first();
  const first = await stream.getByRole("article").count();
  const drifts: number[] = [];
  let oldestIndex = Number.POSITIVE_INFINITY;
  while (oldestIndex > 10_000 - PAGED_ROWS) {
    const step = await pageBack(stream);
    expect(
      step.oldest,
      `page ${drifts.length + 1} loaded older rows`
    ).toBeLessThan(step.before);
    drifts.push(step.drift);
    oldestIndex = step.oldest;
  }
  info.annotations.push({
    type: "paging",
    description: `first ${first} rows, ${drifts.length} pages, max drift ${Math.max(...drifts).toFixed(2)}px, oldest #${oldestIndex}`,
  });
  expect(first, "first page").toBeLessThanOrEqual(50);
  expect(Math.max(...drifts), "anchor drift while a page lands").toBeLessThan(
    DRIFT_TOLERANCE_PX
  );
  expect(oldestIndex, "oldest loaded message").toBeLessThanOrEqual(
    10_000 - PAGED_ROWS
  );
  await expectRowsPainted(page);
});
