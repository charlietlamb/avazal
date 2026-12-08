import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { mockOnly } from "../ledger/support/tier";
import { ESCALATIONS, seedTriggers, triggerRow } from "../trigger-seed";

const RUNS_TAB = /Runs/;
const RUNS_VIEW = /view=runs/;
const SELECTED_RUN = /[?&]run=/;
const SLACK = /^Slack/;
const GITHUB = /^GitHub/;
const DEPLOYS = /^Deploys/;
const PULL_REQUESTS = /^Pull requests/;
const LINEAR_LABELS = /^Linear labels/;
const REPOSITORIES = /^Repositories/;
const CHANNEL_GONE = "The Avazal bot can’t post in this channel";
const BOT_LEFT = "The Avazal bot isn't in #design, so it can't post there.";
const NOTE = "Describe a trigger";
const WORKSPACE_PROMPT = /^(Prompt|Describe a trigger)$/;
const ACME = "Tell me when Acme's fix ships";
const PREVIEWS = "Preview deploys";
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
  await page.goto(`/w/settings/triggers/${id}?tab=runs`);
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
      await expect(triggerRow(page, ACME)).toBeVisible(COLD_ROUTE);
      await shot(page, `ledger-list-${colorScheme}`);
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

      await page.keyboard.press("Escape");
      await page.goto("/triggers?view=runs");
      const posted = page
        .locator('[data-design="trigger-run"]')
        .filter({ hasText: "ENG-418" })
        .filter({ hasText: "#shipped" });
      await expect(posted).toBeVisible(COLD_ROUTE);
      await shot(page, `ledger-runs-${colorScheme}`);
      await posted.getByRole("button").press("Enter");
      await expect(page).toHaveURL(SELECTED_RUN);
      const runUrl = page.url();
      await page.goto(runUrl);
      await expect(posted.getByRole("button")).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await expect(
        page.getByRole("complementary", { name: "Run details" })
      ).toContainText("#shipped");
      await shot(page, `ledger-channel-run-${colorScheme}`);
      await page
        .getByRole("button", { name: "Close run details" })
        .press("Enter");
      await expect(posted.getByRole("button")).toBeFocused();
    });
  }

  test("ledger runs", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/triggers");
    const toolbar = page.getByRole("toolbar", { name: "Trigger controls" });
    await toolbar.getByRole("radio", { name: "Triggers" }).press("ArrowRight");
    await expect(page).toHaveURL(RUNS_VIEW);
    await expect(toolbar.getByRole("radio", { name: "Runs" })).toBeChecked();
    const runs = page.locator('[data-design="trigger-run"]');
    const unsent = runs.filter({ hasText: "ENG-409" });
    await expect(unsent).toBeVisible(COLD_ROUTE);
    await shot(page, "ledger-runs");
    const search = toolbar.getByRole("searchbox", { name: "Search runs" });
    await search.fill("eng-409");
    await expect(unsent).toBeVisible();
    await expect(runs.filter({ hasText: "ENG-421" })).toHaveCount(0);
    await search.press("Escape");
    await expect(runs.filter({ hasText: "ENG-421" }).first()).toBeVisible();
    await unsent.click();
    await expect(page.getByText(CHANNEL_GONE).first()).toBeVisible();
    await shot(page, "ledger-run-pane");
    await runs.filter({ hasText: "ENG-421" }).first().click();
    await shot(page, "ledger-run-pane-pending");
    await runs.filter({ hasText: "ENG-421" }).nth(1).click();
    await shot(page, "ledger-run-pane-maybe-sent");

    await page.getByRole("button", { name: "Close run details" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    const outcomes = toolbar.getByRole("button", { name: "Outcome" });
    await outcomes.click();
    await page.getByRole("menuitem", { name: "Not sent" }).click();
    await expect(unsent).toBeVisible();
    await expect(runs.filter({ hasText: "ENG-421" })).toHaveCount(0);
    await expect(
      toolbar.getByRole("button", { name: "New trigger" })
    ).toBeInViewport();
    await shot(page, "ledger-runs-narrow");
  });
});
