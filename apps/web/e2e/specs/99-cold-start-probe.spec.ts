import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";

const RTT_MS = Number(process.env.PROBE_RTT_MS ?? 150);
const REACTION_MS = Number(process.env.PROBE_REACTION_MS ?? 1000);
const CLICKS = 6;
const FILES = /\/files\//;
const QUERY = /\?.*/;
const API = / \/(v1|api)\//;
const LOADING =
  "main [role=status]:not([data-sync-state]), main [aria-busy=true], main [data-skeleton], main .animate-spin";

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test("cold start probe", async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const tasks: [number, number][] = [];
    (window as unknown as { __tasks: typeof tasks }).__tasks = tasks;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        tasks.push([Math.round(entry.startTime), Math.round(entry.duration)]);
      }
    }).observe({ type: "longtask", buffered: true });
    const seen = new MutationObserver(() => {
      if (
        document.querySelector('[data-design=chat-sidebar] a[href*="chcv_"]')
      ) {
        (window as unknown as { __sidebarAt: number }).__sidebarAt = Math.round(
          performance.now()
        );
        seen.disconnect();
      }
    });
    document.addEventListener("DOMContentLoaded", () =>
      seen.observe(document.body, { childList: true, subtree: true })
    );
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: RTT_MS,
    downloadThroughput: (50 * 1024 * 1024) / 8,
    uploadThroughput: (20 * 1024 * 1024) / 8,
  });
  if (process.env.PROBE_BLOCK_FILES) {
    await page.route(FILES, (route) => route.abort());
  }
  const started = Date.now();
  const log: { kind: string; path: string; at: number; end?: number }[] = [];
  const kindOf = (path: string) =>
    path
      .replace(/chcv_[a-z0-9]+|chws_[a-z0-9]+|F[0-9A-Z]{6,}|\d{6,}/g, ":id")
      .replace(QUERY, "");
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http")) {
      log.push({
        kind: `${request.method()} ${kindOf(url.pathname)}${url.pathname.includes("/files/") ? url.search : ""}`,
        path: url.pathname,
        at: Date.now() - started,
      });
    }
  });
  const finish = (request: { url: () => string }) => {
    const path = new URL(request.url()).pathname;
    const entry = log.find(
      (item) => item.path === path && item.end === undefined
    );
    if (entry) {
      entry.end = Date.now() - started;
    }
  };
  page.on("requestfinished", finish);
  page.on("requestfailed", finish);

  await page.goto("/chat?tab=all", { waitUntil: "commit" });
  const links = chatSidebar(page).locator('a[href*="chcv_"]');
  await expect(links.first()).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => "__sidebarAt" in window);
  const sidebarAt = await page.evaluate(
    () => (window as unknown as { __sidebarAt: number }).__sidebarAt
  );
  await page.waitForTimeout(REACTION_MS);
  const hrefs = (
    await links.evaluateAll((all) => [
      ...new Set(all.map((link) => link.getAttribute("href") ?? "")),
    ])
  ).slice(0, CLICKS);

  const opens: {
    href: string;
    ms: number;
    loading: boolean;
    queued: number;
  }[] = [];
  for (const href of hrefs) {
    const clickAt = Date.now() - started;
    const queued = log.filter(
      (item) =>
        item.at <= clickAt && (item.end ?? Number.POSITIVE_INFINITY) > clickAt
    ).length;
    const result = await page.evaluate(
      ({ href, loadingSelector }) =>
        new Promise<{ ms: number; loading: boolean }>((resolve) => {
          const before = new Set(
            [...document.querySelectorAll("main [data-message]")].map((node) =>
              node.getAttribute("data-message")
            )
          );
          let loading = false;
          const observer = new MutationObserver(() => {
            loading ||= document.querySelector(loadingSelector) !== null;
          });
          observer.observe(document.body, {
            attributes: true,
            childList: true,
            subtree: true,
          });
          const link = document.querySelector<HTMLElement>(
            `[data-design=chat-sidebar] a[href="${href}"]`
          );
          const t0 = performance.now();
          link?.click();
          const check = () => {
            const ids = [
              ...document.querySelectorAll("main [data-message]"),
            ].map((node) => node.getAttribute("data-message"));
            const fresh = ids.length > 0 && ids.every((id) => !before.has(id));
            const elapsed = performance.now() - t0;
            if (
              (fresh && document.querySelector(loadingSelector) === null) ||
              elapsed > 15_000
            ) {
              observer.disconnect();
              resolve({
                ms: fresh ? elapsed : Number.POSITIVE_INFINITY,
                loading,
              });
              return;
            }
            requestAnimationFrame(check);
          };
          check();
        }),
      { href, loadingSelector: LOADING }
    );
    opens.push({ href, queued, ...result });
    await page.waitForTimeout(300);
  }
  const counts = new Map<string, number>();
  for (const { kind, at } of log) {
    if (at < sidebarAt + 15_000) {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
  }
  const paint = await page.evaluate(() => {
    const [nav] = performance.getEntriesByType(
      "navigation"
    ) as PerformanceNavigationTiming[];
    const scripts = performance
      .getEntriesByType("resource")
      .filter((entry) =>
        entry.name.endsWith(".js")
      ) as PerformanceResourceTiming[];
    const tasks = (window as unknown as { __tasks: [number, number][] })
      .__tasks;
    return {
      longTaskMs: tasks.reduce((sum, [, ms]) => sum + ms, 0),
      longTasks: tasks.filter(([, ms]) => ms > 100),
      lateResources: (
        performance.getEntriesByType("resource") as PerformanceResourceTiming[]
      )
        .filter(
          (entry) => entry.responseEnd > 6000 && !entry.name.includes("/v1/")
        )
        .map(
          (entry) =>
            `${Math.round(entry.startTime)}-${Math.round(entry.responseEnd)} ${entry.name.slice(-60)}`
        ),
      loadEvent: Math.round(nav?.loadEventEnd ?? 0),
      domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0),
      scripts: scripts.length,
      lastScriptEnd: Math.round(
        Math.max(0, ...scripts.map((s) => s.responseEnd))
      ),
    };
  });
  const report = {
    rttMs: RTT_MS,
    sidebarAt,
    paint,
    beforeSidebar: log
      .filter(({ at }) => at < sidebarAt)
      .map(({ kind, at, end }) => `${at}-${end ?? "?"} ${kind}`),
    opens,
    requestsFirst15s: log.filter(({ at }) => at < sidebarAt + 15_000).length,
    byKind: [...counts].toSorted((a, b) => b[1] - a[1]),
  };
  await page.waitForTimeout(Number(process.env.PROBE_SETTLE_MS ?? 25_000));
  const reloadAt = Date.now() - started;
  await page.reload({ waitUntil: "commit" });
  await page.waitForFunction(() => "__sidebarAt" in window, undefined, {
    timeout: 60_000,
  });
  const warmSidebarAt = await page.evaluate(
    () => (window as unknown as { __sidebarAt: number }).__sidebarAt
  );
  await page.waitForTimeout(15_000);
  const warmApi = log.filter(
    ({ at, kind }) => at >= reloadAt && API.test(kind)
  );
  const warmKinds = new Map<string, number>();
  for (const { kind } of warmApi) {
    warmKinds.set(kind, (warmKinds.get(kind) ?? 0) + 1);
  }
  Object.assign(report, {
    warmSidebarAt,
    warmApi: warmApi.length,
    warmKinds: [...warmKinds].toSorted((a, b) => b[1] - a[1]),
  });
  writeFileSync(
    `${process.env.PROBE_OUT ?? "/tmp/qa/probe"}-${test.info().repeatEachIndex}.json`,
    JSON.stringify(report, null, 2)
  );
  await context.close();
});
