import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

interface Fixture {
  readonly detailed: readonly { readonly seq: number }[];
  readonly preview: readonly { readonly seq: number }[];
}

export interface Served {
  bytes: number;
  firstSearchAt?: number;
  requests: number;
}

interface ProbeWindow {
  __firstRowAt?: number;
  __firstRowEpoch?: number;
}

const fixture = (): Fixture =>
  JSON.parse(readFileSync(process.env.LOG_BENCH_FIXTURE ?? "", "utf8"));

const latency = (cursor: string | undefined) =>
  Number(
    cursor ? process.env.LOG_BENCH_NEXT_MS : process.env.LOG_BENCH_FIRST_MS
  );

export const serveFixture = async (page: Page, served: Served) => {
  const { detailed, preview } = fixture();
  const nextSeq = detailed[0]?.seq ?? 0;
  await page.route("**/api/ledger/v1/events.tail", (route) =>
    route.fulfill({ json: { items: [], nextSeq } })
  );
  await page.route("**/api/ledger/v1/events.search", async (route) => {
    const { cursor, format, limit } = route.request().postDataJSON();
    const rows = format === "preview" ? preview : detailed;
    const offset = Number(cursor || 0);
    const end = Math.min(offset + limit, rows.length);
    const body = JSON.stringify({
      items: rows.slice(offset, end),
      nextCursor: end < rows.length ? String(end) : null,
      asOfSeq: nextSeq,
    });
    await new Promise((resolve) => setTimeout(resolve, latency(cursor)));
    served.requests += 1;
    served.bytes += body.length;
    served.firstSearchAt ??= Date.now();
    await route.fulfill({ body, contentType: "application/json" });
  });
};

export const watchFirstRow = (page: Page) =>
  page.addInitScript(() => {
    const store = window as ProbeWindow;
    new MutationObserver((_, observer) => {
      if (document.querySelector("[data-index]")) {
        store.__firstRowAt = performance.now();
        store.__firstRowEpoch = Date.now();
        observer.disconnect();
      }
    }).observe(document, { childList: true, subtree: true });
  });

export const firstRow = async (page: Page) => {
  await page.locator("[data-index]").first().waitFor({ timeout: 60_000 });
  return page.evaluate(() => {
    const store = window as ProbeWindow;
    return { at: store.__firstRowAt ?? 0, epoch: store.__firstRowEpoch ?? 0 };
  });
};

export const fling = (page: Page, pxPerSecond: number, ms: number) =>
  page.getByTestId("log-scroll").evaluate(
    (node, [speed, duration]) =>
      new Promise((resolve) => {
        const frames: number[] = [];
        let skeletonFrames = 0;
        let longTasks = 0;
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            longTasks += entry.duration;
          }
        });
        observer.observe({ type: "longtask", buffered: false });
        const began = performance.now();
        let last = began;
        const view = node.getBoundingClientRect();
        const step = (now: number) => {
          frames.push(now - last);
          node.scrollTop += (speed * (now - last)) / 1000;
          last = now;
          const skeleton = node.querySelector("[data-testid=log-row-skeleton]");
          const top =
            skeleton?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY;
          if (top < view.bottom) {
            skeletonFrames += 1;
          }
          if (now - began < duration) {
            requestAnimationFrame(step);
            return;
          }
          observer.disconnect();
          resolve({
            rows: node.querySelectorAll("[data-index]").length,
            scrolled: node.scrollTop,
            frames: frames.length,
            skeletonFrames,
            slowFrames: frames.filter((frame) => frame > 50).length,
            worstFrameMs: Math.round(Math.max(...frames)),
            longTaskMs: Math.round(longTasks),
          });
        };
        requestAnimationFrame(step);
      }),
    [pxPerSecond, ms] as const
  );
