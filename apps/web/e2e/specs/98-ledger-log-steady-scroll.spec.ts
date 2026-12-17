import { expect, type Page, test } from "@playwright/test";

const SEARCH = "**/api/ledger/v1/events.search";
const TAIL = "**/api/ledger/v1/events.tail";
const TOTAL = 5000;
const PAGE_MS = Number(process.env.LOG_SCROLL_PAGE_MS ?? 500);
const WHEEL_PX = 600;
const WHEEL_EVERY_MS = 100;
const SCROLL_ROWS = 1500;
const MAX_WHEELS = 400;

interface ProbeWindow {
  __skeletonFrames?: number;
}

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs the Ledger proxy enabled with VITE_LEDGER_API_URL=/api/ledger"
);

const NOW = Date.now();

const events = Array.from({ length: TOTAL }, (_, index) => {
  const at = new Date(NOW - (index + 1) * 60_000).toISOString();
  return {
    id: `evt_${String(index).padStart(24, "0")}`,
    seq: TOTAL - index,
    organizationId: "org_e2e",
    sourceId: "src_slack",
    logicalId: `slack:${index}`,
    type: "slack.message.posted",
    subject: `slack:T01/C01/${index}`,
    title: "Message",
    text: `event ${String(index).padStart(4, "0")}`,
    occurredAt: at,
    receivedAt: at,
    timeSource: "occurred",
    refs: [],
    data: { channel: "eng" },
  };
});

const serveEvents = async (page: Page, limits: number[]) => {
  await page.route(TAIL, (route) =>
    route.fulfill({ json: { items: [], nextSeq: TOTAL } })
  );
  await page.route(SEARCH, async (route) => {
    const { cursor, limit } = route.request().postDataJSON();
    const offset = Number(cursor ?? 0);
    const end = Math.min(offset + limit, TOTAL);
    await new Promise((resolve) => setTimeout(resolve, PAGE_MS));
    await route.fulfill({
      json: {
        items: events.slice(offset, end),
        nextCursor: end < TOTAL ? String(end) : null,
        asOfSeq: TOTAL,
      },
    });
    limits.push(limit);
  });
};

const watchSkeletons = (page: Page) =>
  page.addInitScript(() => {
    const probe = window as ProbeWindow;
    probe.__skeletonFrames = 0;
    const frame = () => {
      const seen = [
        ...document.querySelectorAll("[data-testid='log-row-skeleton']"),
      ].some((row) => {
        const { top, bottom } = row.getBoundingClientRect();
        return bottom > 0 && top < window.innerHeight;
      });
      probe.__skeletonFrames = (probe.__skeletonFrames ?? 0) + Number(seen);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });

const skeletonFrames = (page: Page) =>
  page.evaluate(() => (window as ProbeWindow).__skeletonFrames ?? 0);

test("steady scrolling through a long Log never reaches a skeleton", async ({
  page,
}, info) => {
  const limits: number[] = [];
  await serveEvents(page, limits);
  await watchSkeletons(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/log");
  await expect(page.getByText("event 0000")).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => limits.length).toBeGreaterThan(1);
  const scroller = page.getByTestId("log-scroll");
  await scroller.hover();
  const before = await skeletonFrames(page);
  const started = Date.now();
  const target = `event ${String(SCROLL_ROWS).padStart(4, "0")}`;
  for (
    let step = 0;
    step < MAX_WHEELS &&
    !(await page.getByText(target, { exact: true }).isVisible());
    step++
  ) {
    await page.mouse.wheel(0, WHEEL_PX);
    await page.waitForTimeout(WHEEL_EVERY_MS);
  }
  await expect(page.getByText(target, { exact: true })).toBeVisible();
  const seconds = (Date.now() - started) / 1000;
  await page.screenshot({
    path: info.outputPath("log-steady-scroll-dark.png"),
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.screenshot({
    path: info.outputPath("log-steady-scroll-light.png"),
  });
  const frames = (await skeletonFrames(page)) - before;
  await info.attach("scroll.json", {
    body: JSON.stringify({ seconds, frames, limits }),
    contentType: "application/json",
  });
  expect(frames).toBe(0);
  expect(limits[0]).toBe(25);
  expect(new Set(limits.slice(1))).toEqual(new Set([100]));
});
