import { expect, test } from "@playwright/test";

const SOURCES_LIST = "**/api/ledger/v1/sources.list";
const EMPTY_EVENTS = "**/api/ledger/v1/events.search";
const EVENT_TAIL = "**/api/ledger/v1/events.tail";
const FILTER_PARAMS = /[?&](q|sources|people)=/;
const SOURCES_GRID = /\/sources\?view=grid$/;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs the Ledger proxy enabled with VITE_LEDGER_API_URL=/api/ledger"
);

test.beforeEach(async ({ page }) => {
  await page.route(EVENT_TAIL, (route) =>
    route.fulfill({ json: { items: [], nextSeq: 0 } })
  );
  await page.route(EMPTY_EVENTS, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, asOfSeq: 0 } })
  );
});

test("an empty workspace can open the Sources grid", async ({ page }, info) => {
  await page.route(SOURCES_LIST, (route) =>
    route.fulfill({ json: { items: [] } })
  );
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "No sources connected yet" })
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("log-setup-dark.png") });
  await page.getByRole("link", { name: "Connect a source" }).click();
  await expect(page).toHaveURL(SOURCES_GRID);
  await expect(
    page.getByRole("button", { name: "Webhook", exact: true })
  ).toBeVisible();
});

test("a failed background refresh keeps the empty workspace's setup prompt", async ({
  page,
}, info) => {
  let failing = false;
  let failures = 0;
  await page.route(SOURCES_LIST, (route) => {
    if (!failing) {
      return route.fulfill({ json: { items: [] } });
    }
    failures += 1;
    return route.fulfill({ status: 500, json: {} });
  });
  await page.goto("/");
  const setup = page.getByRole("heading", { name: "No sources connected yet" });
  await expect(setup).toBeVisible();
  failing = true;
  await page.evaluate(() => {
    for (const state of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: state,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
  await expect.poll(() => failures, { timeout: 20_000 }).toBeGreaterThan(3);
  await page.waitForTimeout(500);
  await expect(setup).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Connect a source" })
  ).toBeVisible();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`setup-${scheme}.png`) });
  }
});

test("a quiet Log can widen the date range", async ({ page }, info) => {
  await page.route(SOURCES_LIST, (route) =>
    route.fulfill({ json: { items: [{ id: "src_example" }] } })
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "No events in this date range" })
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("log-quiet-light.png") });
  const widen = page.getByRole("button", { name: "Show this month" });
  await widen.click();
  await expect(page.getByRole("button", { name: "This month" })).toBeVisible();
  await expect(widen).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Connect a source" })
  ).toHaveCount(0);
});

test("clearing a no-match search also cancels a pending edit and preserves the date range", async ({
  page,
}, info) => {
  await page.route(SOURCES_LIST, (route) =>
    route.fulfill({ json: { items: [] } })
  );
  await page.setViewportSize({ width: 390, height: 790 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(
    "/?range=today&q=unmatched&sources=%5B%22github%22%5D&people=%5B%22example%22%5D"
  );
  await expect(
    page.getByRole("heading", { name: "No events match these filters" })
  ).toBeVisible();
  const clear = page.getByRole("button", { name: "Clear filters" });
  await expect(clear).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: info.outputPath("log-filtered-light-narrow.png"),
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({
    path: info.outputPath("log-filtered-dark-narrow.png"),
  });
  const search = page.getByPlaceholder("Search events");
  await page.clock.install();
  await search.fill("pending");
  await clear.click();
  await page.clock.fastForward(500);
  await expect(search).toHaveValue("");
  await expect(page).not.toHaveURL(FILTER_PARAMS);
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No sources connected yet" })
  ).toBeVisible();
});

test("a failed source lookup does not claim the workspace has no sources", async ({
  page,
}) => {
  await page.route(SOURCES_LIST, (route) =>
    route.fulfill({ status: 403, json: { message: "Forbidden" } })
  );
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/v1/sources.list") && response.status() === 403
    ),
    page.goto("/"),
  ]);
  await expect(
    page.getByRole("heading", { name: "No events in this date range" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Connect a source" })
  ).toHaveCount(0);
});
