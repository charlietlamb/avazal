import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { mockOnly } from "../ledger/support/tier";
import { ESCALATIONS, seedTriggers, triggerRow } from "../trigger-seed";

const RUNS_TAB = /Runs/;
const GITHUB = /^GitHub/;
const DEPLOYS = /^Deploys/;
const LINEAR_LABELS = /^Linear labels/;
const CONNECT_SLACK = /Connect Slack to get trigger DMs/;
const ACME = "Tell me when Acme's fix ships";
const ACME_ID = "trg_acme0000000000000000000000";
const COLD_ROUTE = { timeout: 30_000 };

const SHOTS =
  process.env.SHOTS_DIR ??
  join(import.meta.dirname, "../test-results/trigger-shots");

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(600);
  await page.screenshot({
    animations: "disabled",
    path: join(SHOTS, `${name}.png`),
  });
};

test("workspace trigger surfaces", async ({ page }) => {
  test.setTimeout(300_000);
  const { ids } = await seedTriggers(page);
  const id = ids.escalations ?? "";
  await page.goto("/w/settings/triggers");
  await expect(triggerRow(page, ESCALATIONS)).toBeVisible(COLD_ROUTE);
  await shot(page, "workspace-list");
  await triggerRow(page, ESCALATIONS).click();
  await expect(page.locator('[data-design="trigger-pane"]')).toBeVisible();
  await shot(page, "workspace-pane");
  await page.goto("/w/settings/triggers?view=runs");
  await expect(page.getByRole("tab", { name: RUNS_TAB })).toBeVisible(
    COLD_ROUTE
  );
  await shot(page, "workspace-runs");
  await page.goto(`/w/settings/triggers/${id}?detailed=true`);
  await expect(page.locator('[data-design="when-chip"]')).toBeVisible(
    COLD_ROUTE
  );
  await shot(page, "workspace-editor");
  await page.locator('[data-design="when-chip"]').click();
  await expect(page.locator('[data-design="when-menu"]')).toBeVisible();
  await shot(page, "workspace-editor-when");
  await page.keyboard.press("Escape");
  await page.goto(`/w/settings/triggers/${id}?tab=runs`);
  await expect(page.getByText("Webhooks are failing").first()).toBeVisible(
    COLD_ROUTE
  );
  await shot(page, "workspace-trigger-runs");
  await page.goto("/w/settings/triggers/new");
  await expect(page.locator('[data-design="when-chip"]')).toBeVisible(
    COLD_ROUTE
  );
  await shot(page, "workspace-new");
});

test.describe("ledger", () => {
  mockOnly();

  test("ledger mounts the workspace trigger surfaces", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/triggers");
    await expect(triggerRow(page, ACME)).toBeVisible(COLD_ROUTE);
    await shot(page, "ledger-list");
    await triggerRow(page, ACME).click();
    await expect(page.locator('[data-design="trigger-pane"]')).toBeVisible();
    await shot(page, "ledger-pane");
    await page.goto("/triggers?view=runs");
    const failed = page.locator(
      '[data-design="trigger-run"][data-status="failed"]'
    );
    await expect(failed).toBeVisible(COLD_ROUTE);
    await shot(page, "ledger-runs");
    await failed.click();
    await expect(page.getByText(CONNECT_SLACK).first()).toBeVisible();
    await shot(page, "ledger-run-pane");
    await page.goto(`/triggers/${ACME_ID}?detailed=true`);
    await expect(page.locator('[data-design="when-chip"]')).toBeVisible(
      COLD_ROUTE
    );
    await shot(page, "ledger-detail");
    await page.goto(`/triggers/${ACME_ID}?tab=runs`);
    await expect(page.getByText("Backfill Slack history").first()).toBeVisible(
      COLD_ROUTE
    );
    await shot(page, "ledger-trigger-runs");
    await page.goto("/triggers/new");
    await page.locator('[data-design="when-chip"]').click();
    await expect(page.locator('[data-design="when-menu"]')).toBeVisible();
    await page.getByRole("menuitem", { name: GITHUB }).click();
    await page.getByRole("menuitem", { name: DEPLOYS }).click();
    await expect(
      page.getByRole("menuitemcheckbox", { name: "Deployed to production" })
    ).toBeVisible();
    await shot(page, "ledger-new-when");
    await page.keyboard.press("Escape");
    await page.getByRole("menuitem", { name: LINEAR_LABELS }).click();
    await shot(page, "ledger-new-labels");
  });
});
