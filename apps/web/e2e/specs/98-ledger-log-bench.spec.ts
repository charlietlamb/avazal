import { writeFileSync } from "node:fs";
import { test } from "@playwright/test";
import {
  firstRow,
  fling,
  type Served,
  serveFixture,
  watchFirstRow,
} from "../ledger/log-bench";

const SAVED_MS = 4000;
const FLING_MS = 6000;
const SPEEDS = { fast: 4000, fling: 12_000 };

test.skip(
  !process.env.LOG_BENCH_FIXTURE ||
    process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "a benchmark: needs LOG_BENCH_FIXTURE and the Ledger proxy"
);
test.setTimeout(180_000);

test("Log load, revisit and fast scroll", async ({ page }, info) => {
  const cold: Served = { requests: 0, bytes: 0 };
  await serveFixture(page, cold);
  await watchFirstRow(page);
  await page.goto("/log");
  const coldRow = await firstRow(page);
  await page.waitForTimeout(SAVED_MS);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  );
  await page.waitForTimeout(SAVED_MS);

  await page.unrouteAll({ behavior: "wait" });
  const warm: Served = { requests: 0, bytes: 0 };
  await serveFixture(page, warm);
  await page.reload();
  const warmRow = await firstRow(page);
  const warmFromCache =
    warm.firstSearchAt === undefined || warmRow.epoch < warm.firstSearchAt;

  await page.waitForTimeout(SAVED_MS);
  const fast = await fling(page, SPEEDS.fast, FLING_MS);
  await page.reload();
  await firstRow(page);
  await page.waitForTimeout(SAVED_MS);
  const flung = await fling(page, SPEEDS.fling, FLING_MS);

  const report = {
    coldFirstRowMs: Math.round(coldRow.at),
    coldRequests: cold.requests,
    warmFirstRowMs: Math.round(warmRow.at),
    warmFromCache,
    fast,
    fling: flung,
  };
  console.log(JSON.stringify(report));
  writeFileSync(
    process.env.LOG_BENCH_OUT ?? info.outputPath("log-bench.json"),
    JSON.stringify(report, null, 2)
  );
});
