import { expect, type Page, test } from "@playwright/test";

const SEARCH = "**/api/ledger/v1/events.search";
const TAIL = "**/api/ledger/v1/events.tail";
const TOTAL = 450;
const GAP = "gap";
const GAP_AT = 200;
const PAGE_DELAY_MS = 250;
const MESSAGE = /^event \d{4}$/;
const LABEL = /event \d{4}/;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs the Ledger proxy enabled with VITE_LEDGER_API_URL=/api/ledger"
);

const events = Array.from({ length: TOTAL }, (_, index) => {
  const label = `event ${String(index).padStart(4, "0")}`;
  const at = new Date(Date.now() - (index + 1) * 60_000).toISOString();
  return {
    id: `evt_${String(index).padStart(24, "0")}`,
    seq: TOTAL - index,
    organizationId: "org_e2e",
    sourceId: "src_slack",
    logicalId: `slack:${index}`,
    type: "slack.message.posted",
    subject: `slack:T01/C01/${index}`,
    title: "Message",
    text: label,
    occurredAt: at,
    receivedAt: at,
    timeSource: "occurred",
    refs: [],
    data: { channel: "eng" },
  };
});

const pageAt = (cursor: string | undefined, limit: number) => {
  if (cursor === GAP) {
    return { items: [], nextCursor: String(GAP_AT), older: "truncated" };
  }
  const offset = Number(cursor ?? 0);
  const start = offset > 0 ? offset - 1 : 0;
  const end = Math.min(offset + limit, TOTAL);
  const next = end === GAP_AT ? GAP : String(end);
  return {
    items: events.slice(start, end),
    nextCursor: end < TOTAL ? next : null,
  };
};

const serveEvents = async (page: Page, failing: { pages: number }) => {
  await page.route(TAIL, (route) =>
    route.fulfill({ json: { items: [], nextSeq: TOTAL } })
  );
  await page.route(SEARCH, async (route) => {
    const { cursor, limit } = route.request().postDataJSON();
    if (cursor !== undefined && failing.pages > 0) {
      failing.pages -= 1;
      await route.fulfill({ status: 400, json: { message: "Bad cursor" } });
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, PAGE_DELAY_MS));
    await route.fulfill({
      json: { ...pageAt(cursor, limit), asOfSeq: TOTAL },
    });
  });
};

const readRows = (page: Page) =>
  page
    .getByTestId("log-scroll")
    .locator("[data-index]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        index: Number(node.getAttribute("data-index")),
        text: node.textContent ?? "",
      }))
    );

const scrollThroughLog = async (page: Page) => {
  const scroller = page.getByTestId("log-scroll");
  const seen = new Map<number, string>();
  const end = page.getByText("No earlier events");
  for (let step = 0; step < 400 && !(await end.isVisible()); step += 1) {
    await scroller.evaluate((node) => {
      node.scrollTop += node.clientHeight * 3;
    });
    await page.waitForTimeout(16);
    for (const row of await readRows(page)) {
      seen.set(row.index, row.text);
    }
  }
  await expect(end).toBeVisible();
  for (const row of await readRows(page)) {
    seen.set(row.index, row.text);
  }
  return [...seen.values()]
    .map((text) => text.match(LABEL)?.[0])
    .filter((text): text is string => text !== undefined);
};

test("scrolling fast to the bottom loads every event once", async ({
  page,
}, info) => {
  await serveEvents(page, { pages: 0 });
  await page.goto("/");
  await expect(page.getByText("event 0000")).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: info.outputPath("log-top.png") });

  const seen = await scrollThroughLog(page);

  expect(seen).toHaveLength(TOTAL);
  expect(new Set(seen).size).toBe(TOTAL);
  expect(seen.every((text) => MESSAGE.test(text))).toBe(true);
  await expect(page.getByTestId("log-row-skeleton")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("log-end.png") });
});

test("a failed page shows an inline retry that resumes the scroll", async ({
  page,
}, info) => {
  const failing = { pages: 100 };
  await serveEvents(page, failing);
  await page.goto("/");
  await expect(page.getByText("event 0000")).toBeVisible({ timeout: 60_000 });
  const retry = page.getByRole("button", { name: "Retry" });
  await page
    .getByTestId("log-scroll")
    .evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
  await expect(retry).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: info.outputPath("log-retry.png") });

  failing.pages = 0;
  await retry.click();
  await expect(page.getByText("event 0100")).toBeAttached();

  const seen = await scrollThroughLog(page);
  expect(new Set(seen).size).toBe(TOTAL);
});
