import { expect, type Page, test } from "@playwright/test";

const SEARCH = "**/api/ledger/v1/events.search";
const TAIL = "**/api/ledger/v1/events.tail";
const TOTAL = 450;
const GAP = "gap";
const GAP_AT = 125;
const PAGE_DELAY_MS = 400;
const LABEL = /event \d{4}/;
const OPEN_PARAM = /open=/;
const END = "No earlier events";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs the Ledger proxy enabled with VITE_LEDGER_API_URL=/api/ledger"
);

const NOW = Date.now();

const events = Array.from({ length: TOTAL }, (_, index) => {
  const label = `event ${String(index).padStart(4, "0")}`;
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

const serveEvents = async (
  page: Page,
  failing: { pages: number },
  cursors: (string | undefined)[] = []
) => {
  await page.route(TAIL, (route) =>
    route.fulfill({ json: { items: [], nextSeq: TOTAL } })
  );
  await page.route(SEARCH, async (route) => {
    const { cursor, limit } = route.request().postDataJSON();
    cursors.push(cursor);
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

const scroller = (page: Page) => page.getByTestId("log-scroll");

const visibleLabels = (page: Page) =>
  scroller(page)
    .locator("[data-index]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        index: Number(node.getAttribute("data-index")),
        text: node.textContent ?? "",
      }))
    );

const flingToEnd = async (page: Page) => {
  const end = page.getByText(END);
  for (let step = 0; step < 200 && !(await end.isVisible()); step += 1) {
    await scroller(page).evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await page.waitForTimeout(50);
  }
  await expect(async () => {
    await scroller(page).evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await expect(end).toBeInViewport({ timeout: 500 });
  }).toPass();
};

const rowsBelowEnd = (page: Page) =>
  scroller(page).evaluate((node, text) => {
    const footer = [...node.querySelectorAll("div")].find(
      (element) => element.textContent === text
    );
    const top = footer?.getBoundingClientRect().top ?? 0;
    return [...node.querySelectorAll("[data-index]")]
      .filter((row) => !(footer && row.contains(footer)))
      .filter((row) => row.getBoundingClientRect().bottom > top + 0.5)
      .map((row) => row.textContent);
  }, END);

const walkLabels = async (page: Page) => {
  const byIndex = new Map<number, string>();
  await scroller(page).evaluate((node) => node.scrollTo({ top: 0 }));
  for (let step = 0; step < 400; step += 1) {
    for (const row of await visibleLabels(page)) {
      const label = row.text.match(LABEL)?.[0];
      if (label) {
        expect(byIndex.get(row.index) ?? label).toBe(label);
        byIndex.set(row.index, label);
      }
    }
    const done = await scroller(page).evaluate((node) => {
      const bottom = node.scrollTop + node.clientHeight >= node.scrollHeight;
      node.scrollTop += node.clientHeight / 2;
      return bottom;
    });
    if (done) {
      break;
    }
  }
  return [...byIndex.values()];
};

test("scrolling fast to the bottom loads every event once", async ({
  page,
}, info) => {
  await serveEvents(page, { pages: 0 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByText("event 0000")).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: info.outputPath("log-top-dark.png") });

  await flingToEnd(page);
  await page.screenshot({ path: info.outputPath("log-end-dark.png") });
  await expect(page.getByTestId("log-row-skeleton")).toHaveCount(0);

  const labels = await walkLabels(page);
  expect(new Set(labels).size).toBe(labels.length);
  expect(labels).toHaveLength(TOTAL);
});

for (const view of ["events", "chains"] as const) {
  for (const scheme of ["light", "dark"] as const) {
    test(`the ${view} Log ends with its footer below the last row in ${scheme}`, async ({
      page,
    }, info) => {
      await serveEvents(page, { pages: 0 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(view === "chains" ? "/?view=chains" : "/");
      await expect(page.getByText("event 0000")).toBeVisible({
        timeout: 60_000,
      });
      await flingToEnd(page);
      await expect.poll(() => rowsBelowEnd(page)).toEqual([]);
      await page.screenshot({
        path: info.outputPath(`log-end-${view}-${scheme}.png`),
      });
    });
  }
}

test("a narrow light Log prefetches ahead and shows skeletons only while a page is pending", async ({
  page,
}, info) => {
  const cursors: (string | undefined)[] = [];
  await serveEvents(page, { pages: 0 }, cursors);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.getByText("event 0000")).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => cursors).toContain(String(GAP_AT));
  await expect(
    page.getByTestId("log-row-skeleton").first()
  ).not.toBeInViewport();
  await page.screenshot({ path: info.outputPath("log-top-light-375.png") });
  await flingToEnd(page);
  await page.screenshot({ path: info.outputPath("log-end-light-375.png") });
  const labels = await walkLabels(page);
  expect(new Set(labels).size).toBe(TOTAL);
});

test("a deep link to row 400 opens it, steps with j and k, and closes with Escape", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await serveEvents(page, { pages: 0 });
  await page.route("**/api/ledger/v1/events.get", (route) => {
    const { id } = route.request().postDataJSON();
    const event = events.find((candidate) => candidate.id === id);
    return event
      ? route.fulfill({ json: { ...event, links: [] } })
      : route.fulfill({ status: 404, json: { _tag: "NotFound" } });
  });
  const target = events[400];
  await page.goto(`/?open=${target?.id}`);
  const pane = page.getByRole("complementary", { name: "Event" });
  await expect(pane.getByRole("heading", { name: "Message" })).toBeVisible({
    timeout: 60_000,
  });
  await flingToEnd(page);
  await expect(pane.getByRole("button", { name: "Next event" })).toBeEnabled();
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(String(events[401]?.id)));
  await page.keyboard.press("k");
  await page.keyboard.press("k");
  await expect(page).toHaveURL(new RegExp(String(events[399]?.id)));
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(OPEN_PARAM);
  expect(errors).toEqual([]);
});

test("a failed page shows an inline retry that resumes the scroll", async ({
  page,
}, info) => {
  const failing = { pages: 100 };
  await serveEvents(page, failing);
  await page.goto("/");
  await expect(page.getByText("event 0000")).toBeVisible({ timeout: 60_000 });
  const retry = page.getByRole("button", { name: "Retry" });
  await scroller(page).evaluate((node) =>
    node.scrollTo({ top: node.scrollHeight })
  );
  await expect(retry).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: info.outputPath("log-retry.png") });

  failing.pages = 0;
  await retry.click();
  await flingToEnd(page);
  const labels = await walkLabels(page);
  expect(new Set(labels).size).toBe(TOTAL);
});
