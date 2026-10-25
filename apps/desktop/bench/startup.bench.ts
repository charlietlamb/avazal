import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../e2e/desktop";

const RUNS = Number(process.env.BENCH_RUNS ?? 5);
const BUDGETS = {
  shownMs: 350,
  rowsMs: 780,
  interactiveMs: 800,
  memoryMb: 580,
} as const;

type Metric = keyof typeof BUDGETS;
type Sample = Record<Metric, number>;

const median = (values: readonly number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const measure = async (userData: string): Promise<Sample> => {
  const desktop = await launchDesktop(userData);
  const { window, app } = desktop;
  await window.locator("[data-thread]").first().waitFor();
  const rowsMs = await app.evaluate(() => Math.round(performance.now()));
  await window.keyboard.press("j");
  await window.locator("[data-cursor]").first().waitFor();
  const interactiveMs = await app.evaluate(() => Math.round(performance.now()));
  const marks = await app.evaluate(
    () =>
      (globalThis as { __avazalMarks?: Record<string, number> }).__avazalMarks
  );
  const memoryKb = await app.evaluate(({ app: electronApp }) =>
    electronApp
      .getAppMetrics()
      .reduce((sum, metric) => sum + metric.memory.workingSetSize, 0)
  );
  await app.close();
  return {
    shownMs: marks?.shown ?? Number.NaN,
    rowsMs,
    interactiveMs,
    memoryMb: Math.round(memoryKb / 1024),
  };
};

test("startup stays within budget", async ({ browser }) => {
  const userData = mkdtempSync(join(tmpdir(), "avazal-bench-"));
  const first = await launchDesktop(userData);
  await signInDesktop(first, browser);
  await first.app.close();
  await measure(userData);
  const samples: Sample[] = [];
  for (let run = 0; run < RUNS; run++) {
    samples.push(await measure(userData));
  }
  const report = Object.fromEntries(
    (Object.keys(BUDGETS) as Metric[]).map((metric) => [
      metric,
      {
        median: median(samples.map((sample) => sample[metric])),
        budget: BUDGETS[metric],
      },
    ])
  );
  console.log(JSON.stringify(report, null, 2));
  for (const [metric, { median: value, budget }] of Object.entries(report)) {
    expect.soft(value, metric).toBeLessThanOrEqual(budget);
  }
});
