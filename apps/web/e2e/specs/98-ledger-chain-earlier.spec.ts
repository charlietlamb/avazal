import { expect, type Locator, type Page, test } from "@playwright/test";
import { createChainSource, deliverChains } from "../ledger/support/chain-seed";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;
const COMMENTS = 53;
const BODY = "The cache write rate needs its own meter. ".repeat(40);
const EARLIER = /^(Show|Hide) \d+ earlier events$/;
const OPENED = /\/chains\/wrk_[a-z0-9]+$/;

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL"
);
test.use({
  storageState: { cookies: [], origins: [] },
  viewport: { width: 1440, height: 900 },
});
test.setTimeout(240_000);

const at = (minute: number) =>
  new Date(Date.UTC(2026, 11, 7, 18, minute)).toISOString();

const seedLongChain = async (page: Page, run: string) => {
  const source = await createChainSource(page, {
    slot: "$.key",
    eventKey: "earlier:{$.key}",
    type: "{$.type}",
    title: "{$.title}",
    occurredAt: "$.at",
    text: "$.body",
  });
  const item = (n: number) => ({
    key: `${run}-${n}`,
    id: `AUT-${run}`,
    by: run,
    type: n === 0 ? "linear.issue.created" : "linear.comment.created",
    title: n === 0 ? `Bill cache writes ${run}` : `Comment ${n}`,
    at: at(n),
    body: `${n}: ${BODY}`,
  });
  await deliverChains(
    source,
    run,
    Array.from({ length: COMMENTS + 1 }, (_, n) => item(n))
  );
};

const rows = (page: Page) => page.locator("main ol").first().locator("> li");

const timedToggle = async (page: Page, toggle: Locator) => {
  const ledgerCalls: string[] = [];
  const count = (request: { url: () => string }) => {
    if (request.url().includes("/api/ledger/")) {
      ledgerCalls.push(request.url());
    }
  };
  page.on("request", count);
  await toggle.evaluate((button) => {
    const store = window as { __painted?: Promise<number> };
    store.__painted = new Promise((resolve) => {
      button.addEventListener(
        "click",
        () => {
          const start = performance.now();
          const list = button.closest("ol");
          const before = list?.childElementCount;
          const settled = () =>
            list?.childElementCount === before
              ? requestAnimationFrame(settled)
              : requestAnimationFrame(() =>
                  setTimeout(() => resolve(performance.now() - start))
                );
          settled();
        },
        { capture: true, once: true }
      );
    });
  });
  await toggle.click();
  const ms = await page.evaluate(
    () => (window as { __painted?: Promise<number> }).__painted
  );
  page.off("request", count);
  return { ms: Math.round(ms ?? 0), ledgerCalls: ledgerCalls.length };
};

test("a long chain shows its latest events and expands without waiting", async ({
  page,
}, info) => {
  const run = Date.now().toString(36);
  await signInWithTestOrg(page);
  await page.goto("/chains");
  await seedLongChain(page, run);
  const row = page.getByRole("link", {
    name: new RegExp(`Bill cache writes ${run}`),
  });
  await expect(async () => {
    await page.reload();
    await expect(row).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: LOADED });
  await row.click();
  await expect(page).toHaveURL(OPENED);

  const toggle = page.getByRole("button", { name: EARLIER });
  await expect(toggle).toBeVisible({ timeout: LOADED });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath("collapsed.png") });
  const collapsed = await rows(page).allTextContents();
  const above = await toggle.boundingBox();

  const expand = await timedToggle(page, toggle);
  expect(await rows(page).count()).toBeGreaterThan(collapsed.length + 40);
  expect((await toggle.boundingBox())?.y).toBe(above?.y);
  await page.screenshot({ path: info.outputPath("expanded.png") });
  const collapse = await timedToggle(page, toggle);
  expect(await rows(page).allTextContents()).toEqual(collapsed);

  info.annotations.push({
    type: "timing",
    description: JSON.stringify({ expand, collapse, rows: collapsed.length }),
  });
  console.log("chain-earlier timing", JSON.stringify({ expand, collapse }));
  console.log("collapsed rows", JSON.stringify(collapsed));
});
