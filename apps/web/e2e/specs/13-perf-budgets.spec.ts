import { expect, type Page, type Request, test } from "@playwright/test";
import { settle, syntheticClick, syntheticKey } from "../layout-shift";
import { machineSlowdown } from "../machine-speed";
import {
  recordRenders,
  scriptingMs,
  takeRenders,
  timeUntil,
  totalRenders,
} from "../render-probe";

const SAMPLES = 5;
const MEASURED_BASELINES = {
  production: { tabSwitchMs: 8, openMs: 14, cursorScriptMs: 0.5 },
  development: { tabSwitchMs: 23, openMs: 34, cursorScriptMs: 0.9 },
};
const DEV_HEADROOM = 1.5;
const BUDGETS = {
  tabSwitchMs: MEASURED_BASELINES.development.tabSwitchMs * DEV_HEADROOM,
  openMs: MEASURED_BASELINES.development.openMs * DEV_HEADROOM,
  cursorScriptMs: 3,
};
const CURSOR_RENDERS = 8;
const UPDATES_TAB = /^Updates/;
const THREAD_DETAIL = /^\/v1\/mail\/threads\/[^/]+$/;
const WARM_OPEN_MS = 3000;
const EVENT_STREAM = /\/events$/;

const trackRequests = (page: Page) => {
  const open = new Set<Request>();
  page.on("request", (request) => {
    if (!EVENT_STREAM.test(new URL(request.url()).pathname)) {
      open.add(request);
    }
  });
  const close = (request: Request) => open.delete(request);
  page.on("requestfinished", close);
  page.on("requestfailed", close);
  return () => expect.poll(() => open.size).toBe(0);
};

const median = (values: readonly number[]) => {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.POSITIVE_INFINITY;
};

const expectWithinBudget = async (
  page: Page,
  label: string,
  samples: readonly number[],
  budgetMs: number
) => {
  const { slowdown, workloadMs } = await machineSlowdown(page);
  expect(
    median(samples),
    `${label} ms ${samples} against ${budgetMs} x ${slowdown.toFixed(2)} (workload ${workloadMs.toFixed(1)} ms)`
  ).toBeLessThan(budgetMs * slowdown);
};

const tabLink = (page: Page, label: string) =>
  page.locator("nav[aria-label=Inbox] a").filter({ hasText: label });

test("a warm tab switch renders from cache within the budget", async ({
  page,
}) => {
  await page.goto("/inbox?tab=needs_reply");
  await expect(page.locator("ul[data-view='tab:needs_reply']")).toBeVisible();
  await syntheticClick(tabLink(page, "Updates"));
  await expect(page.locator("ul[data-view='tab:updates']")).toBeVisible();
  await settle(page);
  const samples: number[] = [];
  for (let sample = 0; sample < SAMPLES; sample++) {
    for (const [label, tab] of [
      ["Needs reply", "needs_reply"],
      ["Updates", "updates"],
    ] as const) {
      samples.push(
        await timeUntil(page, () => syntheticClick(tabLink(page, label)), {
          present: `ul[data-view="tab:${tab}"]`,
        })
      );
      await settle(page);
    }
  }
  await expectWithinBudget(
    page,
    "warm tab switch",
    samples,
    BUDGETS.tabSwitchMs
  );
});

test("Enter on a prefetched thread paints its header within the budget", async ({
  page,
}) => {
  const requestsSettled = trackRequests(page);
  await page.goto("/inbox?tab=updates");
  await expect(page.locator("ul[data-view='tab:updates']")).toBeVisible();
  const samples: number[] = [];
  for (let sample = 0; sample < SAMPLES; sample++) {
    await syntheticKey(page, "j");
    await requestsSettled();
    await settle(page);
    const id = await page
      .locator("[data-thread][data-cursor]")
      .getAttribute("data-thread");
    samples.push(
      await timeUntil(page, () => syntheticKey(page, "Enter"), {
        present: "[data-subject]",
      })
    );
    await expect(page).toHaveURL(new RegExp(`thread=${id}`));
    await syntheticKey(page, "Escape");
    await expect(page.locator("article")).toHaveCount(0);
    await settle(page);
  }
  await expectWithinBudget(page, "prefetched open", samples, BUDGETS.openMs);
});

test("a j/k cursor move re-renders two rows and costs little script", async ({
  page,
}) => {
  await recordRenders(page);
  const requestsSettled = trackRequests(page);
  await page.goto("/inbox?tab=updates");
  await expect(page.locator("ul[data-view='tab:updates']")).toBeVisible();
  await syntheticKey(page, "j");
  await requestsSettled();
  await settle(page);
  const scripting: number[] = [];
  const renders: Record<string, number>[] = [];
  for (const key of ["j", "j", "k", "j", "k", "j"]) {
    await takeRenders(page);
    scripting.push(await scriptingMs(page, () => syntheticKey(page, key)));
    await requestsSettled();
    renders.push(await takeRenders(page));
  }
  await expectWithinBudget(
    page,
    "j/k scripting",
    scripting,
    BUDGETS.cursorScriptMs
  );
  for (const counts of renders) {
    expect(
      totalRenders(counts),
      `components rendered per press ${JSON.stringify(counts)}`
    ).toBeLessThanOrEqual(CURSOR_RENDERS);
  }
});

test("switching tab warms that list so a thread body paints from cache", async ({
  page,
}) => {
  await page.goto("/inbox?tab=needs_reply");
  await expect(page.locator("ul[data-view='tab:needs_reply']")).toBeVisible();
  await settle(page);
  const warmed = page.waitForRequest(
    (request) =>
      request.url().includes("/v1/mail/thread-details") &&
      new URL(request.url()).searchParams.get("ids") !== null
  );
  await page.getByRole("link", { name: UPDATES_TAB }).first().click();
  await expect(page.locator("ul[data-view='tab:updates']")).toBeVisible();
  await warmed;
  await settle(page);
  /* Clicking marks the thread read and refetches it, so thread reads are held to prove the body paints from the warmed cache. */
  await page.route(
    (url) => THREAD_DETAIL.test(url.pathname),
    () => new Promise<void>(() => undefined)
  );
  await page
    .locator("[data-thread]")
    .filter({ hasText: "Your weekly PostHog digest" })
    .first()
    .click();
  await expect(
    page.locator("[data-testid=email-frame]:not([data-measuring])")
  ).toBeVisible({ timeout: WARM_OPEN_MS });
});
