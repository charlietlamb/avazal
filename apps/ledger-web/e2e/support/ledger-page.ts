import type { Page } from "@playwright/test";
import type { MockFixture } from "../../src/api/mock/fixture";

export const FROZEN_NOW = new Date("2026-12-04T10:55:00Z");

export const openLedger = async (
  page: Page,
  path: string,
  fixture: MockFixture = { bulk: false }
) => {
  await page.clock.setFixedTime(FROZEN_NOW);
  await page.addInitScript((value) => {
    window.__LEDGER_FIXTURE__ = value;
  }, fixture);
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
};

export const openBoard = async (page: Page, slug: string) => {
  await page.goto(`/e2e/reference/index.html?board=${slug}`);
  await page.locator("#root > *").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
};
