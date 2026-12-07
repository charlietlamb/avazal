import { expect, type Page, test } from "@playwright/test";
import { layoutScore, recordShifts, takeShifts } from "../layout-shift";

const SEARCH = "**/api/ledger/v1/events.search";
const TAIL = "**/api/ledger/v1/events.tail";
const TOTAL = 300;
const FIRST_PAGE_DELAY_MS = 800;
const TAIL_SETTLE_MS = 600;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs the Ledger proxy enabled with VITE_LEDGER_API_URL=/api/ledger"
);

const NOW = Date.now();

const wire = (seq: number, at: number, text: string) => ({
  id: `evt_${String(seq).padStart(24, "0")}`,
  seq,
  organizationId: "org_e2e",
  sourceId: "src_slack",
  logicalId: `slack:${seq}`,
  type: "slack.message.posted",
  subject: `slack:T01/C01/${seq}`,
  title: "Message",
  text,
  occurredAt: new Date(at).toISOString(),
  receivedAt: new Date(at).toISOString(),
  timeSource: "occurred",
  refs: [],
  data: { channel: "eng" },
});

const history = Array.from({ length: TOTAL }, (_, index) =>
  wire(TOTAL - index, NOW - (index + 1) * 60_000, `event ${index}`)
);

const serveLog = async (page: Page) => {
  const live: ReturnType<typeof wire>[] = [];
  const tails = { served: 0 };
  let first = true;
  await page.route(TAIL, (route) => {
    const { afterSeq } = route.request().postDataJSON();
    const items = live.filter((event) => event.seq > afterSeq);
    if (items.length > 0) {
      tails.served += 1;
    }
    return route.fulfill({
      json: { items, nextSeq: items.at(-1)?.seq ?? afterSeq },
    });
  });
  await page.route(SEARCH, async (route) => {
    const { cursor, limit } = route.request().postDataJSON();
    const pool = [...live.toReversed(), ...history];
    const offset = Number(cursor ?? 0);
    const end = Math.min(offset + limit, pool.length);
    if (first) {
      first = false;
      await new Promise((resolve) => setTimeout(resolve, FIRST_PAGE_DELAY_MS));
    }
    await route.fulfill({
      json: {
        items: pool.slice(offset, end),
        nextCursor: end < pool.length ? String(end) : null,
        asOfSeq: TOTAL + live.length,
      },
    });
  });
  const arrive = async (count: number) => {
    const before = tails.served;
    for (let index = 0; index < count; index += 1) {
      const seq = TOTAL + live.length + 1;
      live.push(wire(seq, Date.now(), `live ${seq}`));
    }
    await expect.poll(() => tails.served, { timeout: 10_000 }).toBe(before + 1);
    await page.waitForTimeout(TAIL_SETTLE_MS);
  };
  return { arrive };
};

const scroller = (page: Page) => page.getByTestId("log-scroll");

const boxes = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((nodes) =>
      nodes
        .slice(0, 8)
        .map((node) => [
          Math.round(node.getBoundingClientRect().top),
          Math.round(node.getBoundingClientRect().height),
        ])
    );

const rowTop = (page: Page, text: string) =>
  scroller(page)
    .locator("[data-index]", { hasText: text })
    .evaluate((node) => Math.round(node.getBoundingClientRect().top));

const openLog = async (page: Page) => {
  await page.goto("/");
  await expect(page.getByText("event 0", { exact: true })).toBeVisible({
    timeout: 60_000,
  });
};

for (const width of [1440, 390]) {
  test(`the Log skeleton is the loaded layout at ${width}px`, async ({
    page,
  }) => {
    await serveLog(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByTestId("log-row-skeleton").first()).toBeVisible({
      timeout: 60_000,
    });
    const skeleton = await boxes(page, "[data-testid=log-row-skeleton]");
    await expect(page.getByText("event 0", { exact: true })).toBeVisible();
    const loaded = await boxes(
      page,
      "[data-testid=log-scroll] [data-index]:not([data-index='0'])"
    );
    expect(loaded).toEqual(skeleton);
  });
}

test("live rows keep the reading position while scrolled down", async ({
  page,
}) => {
  await recordShifts(page);
  const log = await serveLog(page);
  await openLog(page);
  await scroller(page).evaluate((node) => node.scrollTo({ top: 1500 }));
  const anchor = "event 50";
  await expect(scroller(page).getByText(anchor, { exact: true })).toBeVisible();
  const before = await rowTop(page, anchor);
  await takeShifts(page);
  await log.arrive(3);
  expect(await rowTop(page, anchor)).toBe(before);
  expect(layoutScore(await takeShifts(page))).toBe(0);
  await scroller(page).evaluate((node) => node.scrollTo({ top: 0 }));
  await expect(page.getByText("live 303", { exact: true })).toBeInViewport();
});

test("live rows appear at the top when the Log is scrolled to the top", async ({
  page,
}) => {
  const log = await serveLog(page);
  await openLog(page);
  await log.arrive(2);
  await expect(page.getByText("live 302", { exact: true })).toBeInViewport();
  await expect(scroller(page)).toHaveJSProperty("scrollTop", 0);
});

test("an open event is not scrolled back into view when live rows arrive", async ({
  page,
}) => {
  const log = await serveLog(page);
  await openLog(page);
  await page.getByText("event 3", { exact: true }).click();
  await expect(
    page.getByRole("complementary", { name: "Event" })
  ).toBeVisible();
  await scroller(page).evaluate((node) => node.scrollTo({ top: 1200 }));
  await log.arrive(1);
  const scrollTop = await scroller(page).evaluate((node) => node.scrollTop);
  expect(scrollTop).toBeGreaterThan(1100);
});

test("loading older pages and the live label shift nothing", async ({
  page,
}) => {
  await recordShifts(page);
  await serveLog(page);
  await openLog(page);
  const indicator = page.getByText("Live", { exact: true }).locator("../..");
  const live = await indicator.boundingBox();
  await page.getByPlaceholder("Search events").fill("event 1");
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  expect(await indicator.boundingBox()).toEqual(live);
  await page.getByPlaceholder("Search events").fill("");
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  await takeShifts(page);
  for (let step = 0; step < 20; step += 1) {
    await scroller(page).evaluate((node) => {
      node.scrollTop += node.clientHeight;
    });
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(1000);
  expect(layoutScore(await takeShifts(page))).toBe(0);
});
