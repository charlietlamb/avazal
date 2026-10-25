import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../e2e/desktop";

test("breakdown", async ({ browser }) => {
  const userData = mkdtempSync(join(tmpdir(), "avazal-bench-"));
  const first = await launchDesktop(userData);
  await signInDesktop(first, browser);
  await first.app.close();
  for (let run = 0; run < 3; run++) {
    const { window, app } = await launchDesktop(userData);
    await window.locator("[data-thread]").first().waitFor();
    await window.waitForTimeout(1500);
    const marks = await app.evaluate(
      () => (globalThis as { __avazalMarks?: unknown }).__avazalMarks
    );
    const paint = await window.evaluate(() =>
      performance
        .getEntriesByType("paint")
        .map((e) => `${e.name}=${Math.round(e.startTime)}`)
        .join(" ")
    );
    const memory = await app.evaluate(({ app: a }) =>
      a
        .getAppMetrics()
        .map((m) => `${m.type}:${Math.round(m.memory.workingSetSize / 1024)}`)
        .join(" ")
    );
    console.log(JSON.stringify({ marks, paint, memory }));
    await app.close();
  }
});
