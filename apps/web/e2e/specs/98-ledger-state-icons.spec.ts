import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const SHOTS = new URL("../ledger/.parity/state-icons/", import.meta.url)
  .pathname;
const MOVED = "evt_01log1020linearmoved418";
const MERGED = "evt_01log1042githubmerged1184";
const IN_PROGRESS = /^In progress$/;

mockOnly();
test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  timezoneId: "UTC",
  locale: "en-GB",
});
test.setTimeout(180_000);

const logRow = (page: Page, text: string) =>
  page.getByRole("button", { expanded: false }).filter({ hasText: text });

test("Log rows show the state icon, not a dot", async ({ page }) => {
  await openLedger(page, "/log");
  const moved = logRow(page, "Backfill Slack history").filter({
    hasText: "moved",
  });
  const state = moved.locator("div", { hasText: IN_PROGRESS }).last();
  await expect(state.locator('[data-todo-status="doing"]')).toBeVisible();
  await expect(state.locator("div.size-1\\.5")).toHaveCount(0);

  const merged = logRow(page, "Ledger ingest for Linear").filter({
    hasText: "merged",
  });
  await expect(
    merged.locator('[data-state="pr-merged"]').first()
  ).toBeVisible();
});

test("the event pane shows the state icon beside the State field", async ({
  page,
}) => {
  await openLedger(page, `/?open=${MOVED}`);
  await expect(
    page.locator('[data-todo-status="doing"]').filter({ visible: true })
  ).not.toHaveCount(0);

  await openLedger(page, `/?open=${MERGED}`);
  await expect(
    page.locator('[data-state="pr-merged"]').filter({ visible: true })
  ).not.toHaveCount(0);
});

const SURFACES = [
  ["log", "/", "Backfill Slack history"],
  ["pane-linear", `/?open=${MOVED}`, "State"],
  ["pane-github", `/?open=${MERGED}`, "State"],
  ["chain", "/chains/ENG-412", "opened pull request"],
  ["chain-418", "/chains/ENG-418", "checks passed on"],
  ["chains", "/chains", "Retry failed webhooks once"],
  ["people", "/people/per_dan6", "Dan Okafor"],
  ["people-priya", "/people/per_priya5", "Priya Raman"],
] as const;

for (const colorScheme of ["dark", "light"] as const) {
  test(`state icon surfaces, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    mkdirSync(SHOTS, { recursive: true });
    for (const [name, path, ready] of SURFACES) {
      await openLedger(page, path);
      await expect(
        page.getByText(ready).filter({ visible: true }).first()
      ).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(500);
      await page.screenshot({
        animations: "disabled",
        path: `${SHOTS}${name}-${colorScheme}.png`,
      });
    }
  });
}
