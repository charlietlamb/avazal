import type { Page } from "@playwright/test";

export interface Call {
  bytes: number;
  end: number;
  key: string;
  op: string;
  start: number;
}

export const percentile = (values: readonly number[], share: number) => {
  const sorted = values.filter(Number.isFinite).toSorted((a, b) => a - b);
  const rank = Math.max(0, Math.ceil(share * sorted.length) - 1);
  return Math.round(sorted[rank] ?? Number.NaN);
};

export const spread = (values: readonly number[]) => ({
  p50: percentile(values, 0.5),
  p95: percentile(values, 0.95),
});

export const waterfallDepth = (calls: readonly Call[]) => {
  const depths: number[] = [];
  const ordered = calls.toSorted((a, b) => a.start - b.start);
  for (const [index, call] of ordered.entries()) {
    depths[index] =
      1 +
      Math.max(
        0,
        ...ordered
          .slice(0, index)
          .map((other, at) => (other.end <= call.start ? (depths[at] ?? 0) : 0))
      );
  }
  return Math.max(0, ...depths);
};

export const duplicates = (calls: readonly Call[]) =>
  calls.length - new Set(calls.map(({ key }) => key)).size;

export const watchLedger = (page: Page) => {
  const calls: Call[] = [];
  const scripts = { count: 0, kb: 0, lastEnd: 0 };
  const open = new Map<object, Call>();
  const origin = Date.now();
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.includes("/api/ledger/v1/")) {
      const op = pathname.split("/v1/")[1] ?? pathname;
      const call = {
        op,
        key: `${op}:${request.postData() ?? ""}`,
        start: Date.now() - origin,
        end: Number.POSITIVE_INFINITY,
        bytes: 0,
      };
      open.set(request, call);
      calls.push(call);
    }
  });
  page.on("requestfinished", async (request) => {
    const call = open.get(request);
    const sizes = await request.sizes();
    if (call) {
      call.end = Date.now() - origin;
      call.bytes = Math.max(0, sizes.responseBodySize);
    }
    if (request.resourceType() === "script") {
      scripts.count += 1;
      scripts.lastEnd = Math.max(scripts.lastEnd, Date.now() - origin);
      scripts.kb += Math.max(0, sizes.responseBodySize) / 1024;
    }
  });
  return { calls, scripts, origin };
};

export interface Gate {
  busy: string;
  content: string | null;
  title: string | null;
}

export const readyAt = (page: Page, gate: Gate) =>
  page
    .waitForFunction(
      ({ busy, content, title }) => {
        const shown = (selector: string) =>
          [...document.querySelectorAll(selector)].some(
            (element) => element.getClientRects().length > 0
          );
        const heading = [...document.querySelectorAll("h1")].some(
          (element) =>
            (title === null || element.textContent === title) &&
            element.getClientRects().length > 0
        );
        return heading && !shown(busy) && (content === null || shown(content))
          ? performance.now()
          : false;
      },
      gate,
      { polling: "raf", timeout: 60_000 }
    )
    .then(async (handle) => (await handle.jsonValue()) as number);

export const paintTimes = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ fcp: number; lcp: number; ttfb: number }>((resolve) => {
        const [navigation] = performance.getEntriesByType(
          "navigation"
        ) as PerformanceNavigationTiming[];
        const fcp =
          performance.getEntriesByName("first-contentful-paint")[0]
            ?.startTime ?? Number.NaN;
        new PerformanceObserver((list) => {
          const last = list.getEntries().at(-1);
          resolve({
            fcp,
            lcp: last?.startTime ?? Number.NaN,
            ttfb: navigation?.responseStart ?? Number.NaN,
          });
        }).observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(
          () => resolve({ fcp, lcp: Number.NaN, ttfb: Number.NaN }),
          500
        );
      })
  );
