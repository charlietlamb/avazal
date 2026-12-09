import { expect, type Page } from "@playwright/test";
import type { MockFixture } from "@/ledger/api/mock/fixture";

const FROZEN_NOW = new Date("2026-12-03T10:55:00Z");
const READY_MS = 15_000;
const LOAD_MS = 120_000;
const STABLE_MS = 30_000;
const UNREACHABLE_TITLE = "Can't reach Avazal";

const untilStable = async (page: Page) => {
  let previous = await page.screenshot({ animations: "disabled" });
  await expect
    .poll(
      async () => {
        const next = await page.screenshot({ animations: "disabled" });
        const same = previous.equals(next);
        previous = next;
        return same;
      },
      { timeout: STABLE_MS }
    )
    .toBe(true);
};

export const openLedger = async (
  page: Page,
  path: string,
  fixture: MockFixture = { bulk: false },
  clockStart?: Date
) => {
  if (clockStart === undefined) {
    await page.clock.setFixedTime(FROZEN_NOW);
  } else {
    await page.clock.install({ time: clockStart });
  }
  await page.route(
    ({ hostname }) =>
      !(
        ["127.0.0.1", "localhost"].includes(hostname) ||
        hostname.endsWith(".localhost")
      ),
    (route) => route.abort()
  );
  await page.addInitScript((value) => {
    window.__LEDGER_FIXTURE__ = value;
  }, fixture);
  await expect(async () => {
    await page.goto(path);
    await expect(
      page.locator("main h1").filter({ hasNotText: UNREACHABLE_TITLE }).first()
    ).toBeVisible({ timeout: READY_MS });
  }).toPass({ timeout: LOAD_MS });
  await page.evaluate(() => document.fonts.ready);
  await untilStable(page);
};

export const openBoard = async (page: Page, origin: string, slug: string) => {
  await page.goto(`${origin}/index.html?board=${slug}`);
  await page.locator("#root > *").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
};
