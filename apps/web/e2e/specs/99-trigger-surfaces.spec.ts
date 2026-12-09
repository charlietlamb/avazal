import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { mockOnly } from "../ledger/support/tier";
import {
  DONE_MESSAGE,
  ESCALATIONS,
  seedTriggers,
  triggerRow,
} from "../trigger-seed";

const RUNS_TAB = /Runs/;
const SLACK = /^Slack/;
const GITHUB = /^GitHub/;
const DEPLOYS = /^Deploys/;
const PULL_REQUESTS = /^Pull requests/;
const LINEAR_LABELS = /^Linear labels/;
const REPOSITORIES = /^Repositories/;
const BOT_LEFT = "The Avazal bot isn't in #design, so it can't post there.";
const NOTE = "Describe a trigger";
const WORKSPACE_PROMPT = /^(Prompt|Describe a trigger)$/;
const ACME = "Tell me when Acme's fix ships";
const PREVIEWS = "Preview deploys";
const PRODUCTION = "Production deploys";
const LEDGER_LIST = /\/triggers$/;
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
  await page.goto("/w/settings/triggers");
  await expect(triggerRow(page, ESCALATIONS)).toBeVisible(COLD_ROUTE);
  await shot(page, "workspace-list");
  await triggerRow(page, ESCALATIONS).click();
  await expect(page.locator('[data-design="trigger-pane"]')).toBeVisible();
  const history = page.locator('[data-design="pane-runs"]');
  await expect(history.getByText(DONE_MESSAGE, { exact: false })).toBeVisible();
  await shot(page, "workspace-pane");
  await page.getByRole("link", { name: "All runs" }).click();
  await expect(page.getByRole("tab", { name: RUNS_TAB })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(page.getByRole("button", { name: "Outcome" })).toBeVisible();
  const skipped = page
    .locator('[data-design="trigger-run"][data-status="skipped"]')
    .filter({ hasText: ESCALATIONS });
  await expect(skipped).toBeVisible();
  await skipped.getByRole("button").click();
  await expect(
    page.getByRole("complementary", { name: "Run details" })
  ).toContainText("Close, would run at Relaxed");
  await shot(page, "workspace-runs");
  await page.goto(`/w/settings/triggers/${ids.escalations ?? ""}?tab=runs`);
  await expect(page.getByText("Webhooks are failing").first()).toBeVisible(
    COLD_ROUTE
  );
  await shot(page, "workspace-trigger-runs");
});

test("workspace trigger editor", async ({ page }) => {
  test.setTimeout(300_000);
  const { ids } = await seedTriggers(page);
  const id = ids.escalations ?? "";
  await page.goto(`/w/settings/triggers/${id}?detailed=true`);
  await expect(page.locator('[data-design="when-chip"]')).toBeVisible(
    COLD_ROUTE
  );
  await shot(page, "workspace-editor");
  await page.locator('[data-design="when-chip"]').click();
  await expect(page.locator('[data-design="when-menu"]')).toBeVisible();
  await shot(page, "workspace-editor-when");
  await page.keyboard.press("Escape");
  await page.goto("/w/settings/triggers/new");
  await expect(page.locator('[data-design="when-chip"]')).toBeVisible(
    COLD_ROUTE
  );
  await shot(page, "workspace-new");
  await page.locator('[data-design="when-chip"]').click();
  await page.getByRole("menuitem", { name: GITHUB }).click();
  await expect(
    page.getByRole("menuitem", { name: PULL_REQUESTS })
  ).toBeVisible();
  await shot(page, "workspace-new-github");
  await page.keyboard.press("Escape");
  await page.getByRole("textbox", { name: WORKSPACE_PROMPT }).first().click();
  await page.keyboard.type("Ask @");
  await expect(page.getByRole("option").first()).toBeVisible();
  await shot(page, "workspace-new-mention");
});

test.describe("ledger", () => {
  mockOnly();

  for (const colorScheme of ["light", "dark"] as const) {
    test(`ledger trigger list, detail and dialog (${colorScheme})`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme });
      const dialog = page.locator('[data-design="trigger-dialog"]');
      await page.goto("/triggers");
      const personal = page
        .locator("section")
        .filter({
          has: page.getByRole("heading", { name: "Personal", exact: true }),
        })
        .filter({ has: triggerRow(page, ACME) });
      await expect(personal).toBeVisible(COLD_ROUTE);
      await expect(triggerRow(page, PRODUCTION)).toBeVisible();
      await expect(
        personal
          .locator('[data-design="trigger-row"]')
          .filter({ hasText: PRODUCTION })
      ).toBeVisible();
      const toolbar = page.getByRole("toolbar", { name: "Trigger controls" });
      await expect(toolbar.getByRole("radio")).toHaveCount(0);
      await expect(
        toolbar.getByRole("button", { name: "Outcome" })
      ).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Organization", exact: true })
      ).toHaveCount(0);
      await shot(page, `ledger-list-${colorScheme}`);
      const search = toolbar.getByRole("searchbox", {
        name: "Search triggers",
      });
      await search.fill("preview");
      await expect(triggerRow(page, PREVIEWS)).toBeVisible();
      await expect(triggerRow(page, ACME)).toHaveCount(0);
      await search.fill("no such trigger");
      await expect(
        page.getByText("No triggers match this search")
      ).toBeVisible();
      await page.getByRole("button", { name: "Clear search" }).click();
      await expect(search).toBeFocused();
      await triggerRow(page, ACME).click();
      await expect(page.locator('[data-design="trigger-detail"]')).toBeVisible(
        COLD_ROUTE
      );
      await shot(page, `ledger-detail-${colorScheme}`);
      await page.getByRole("button", { name: `${ACME} actions` }).click();
      await page.getByRole("menuitem", { name: "Edit" }).click();
      await expect(dialog.getByText("Edit trigger")).toBeVisible();
      await shot(page, `ledger-edit-${colorScheme}`);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await page.goto("/triggers/new");
      await expect(dialog.getByText("New trigger")).toBeVisible(COLD_ROUTE);
      await shot(page, `ledger-new-${colorScheme}`);
      await dialog.locator('[data-design="when-chip"]').click();
      await expect(page.locator('[data-design="when-menu"]')).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Only if" })).toHaveCount(
        0
      );
      await expect(page.getByRole("menuitem", { name: SLACK })).toHaveCount(0);
      await page.getByRole("menuitem", { name: GITHUB }).click();
      await expect(
        page.getByRole("menuitem", { name: PULL_REQUESTS })
      ).toBeVisible();
      await page.getByRole("menuitem", { name: DEPLOYS }).click();
      await expect(
        page.getByRole("menuitemcheckbox", { name: "Deployed to production" })
      ).toBeVisible();
      await shot(page, `ledger-new-when-${colorScheme}`);
      await page.keyboard.press("Escape");
      await page.getByRole("menuitem", { name: LINEAR_LABELS }).click();
      await shot(page, `ledger-new-labels-${colorScheme}`);
      await page.keyboard.press("Escape");
      await page.getByRole("menuitem", { name: REPOSITORIES }).click();
      await expect(
        page.getByRole("menuitemcheckbox", { name: "avazal" })
      ).toBeVisible();
      await shot(page, `ledger-new-repositories-${colorScheme}`);
    });
  }

  for (const colorScheme of ["light", "dark"] as const) {
    test(`ledger note mentions a channel (${colorScheme})`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme });
      const dialog = page.locator('[data-design="trigger-dialog"]');
      const note = dialog.getByRole("textbox", { name: NOTE });
      await page.goto("/triggers/new");
      await expect(note).toBeVisible(COLD_ROUTE);
      await note.click();
      await page.keyboard.type("Post the fix in #te");
      const options = page.getByRole("option");
      await expect(options.filter({ hasText: "team" })).toBeVisible();
      await expect(options.filter({ hasText: "DMs" })).toHaveCount(0);
      await shot(page, `ledger-mention-menu-${colorScheme}`);
      await page.keyboard.press("Enter");
      await page.keyboard.type("when it ships");
      await expect(note.locator('[data-kind="channel"]')).toContainText("team");
      await shot(page, `ledger-mention-chip-${colorScheme}`);

      await page.goto("/triggers");
      await triggerRow(page, PREVIEWS).click();
      await page.getByRole("button", { name: `${PREVIEWS} actions` }).click();
      await page.getByRole("menuitem", { name: "Edit" }).click();
      await expect(dialog.getByText("Edit trigger")).toBeVisible();
      await note.click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Thanks");
      await dialog.getByRole("button", { name: "Save" }).click();
      await expect(dialog.getByText(BOT_LEFT)).toHaveCount(1);
      await shot(page, `ledger-mention-refused-${colorScheme}`);
    });
  }

  test("old Ledger Runs URLs land on the Personal list", async ({ page }) => {
    for (const url of [
      "/triggers?view=runs&run=production1&of=trg_production&status=failed&cause=retry",
      "/triggers/runs",
    ]) {
      await page.goto(url);
      await expect(page).toHaveURL(LEDGER_LIST);
      await expect(
        page.getByRole("heading", { name: "Personal", exact: true })
      ).toBeVisible(COLD_ROUTE);
      await expect(triggerRow(page, ACME)).toBeVisible();
      await expect(page.locator('[data-design="trigger-runs"]')).toHaveCount(0);
    }
  });
});
