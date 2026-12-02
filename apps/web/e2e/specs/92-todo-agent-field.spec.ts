import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const SHEET = "/dev/todo-sheet";
const ROW = '[data-design="todo-row"]';
const CELL = '[data-cell*=":avz:"]';
const PANE = '[data-design="todo-pane-fields"]';
const GROUP = '[data-design="todo-group"]';
const PICK = '[data-design="todo-pane-agent-pick"]';
const FIELDS = {
  ada: "Triage the flaky checkout e2e",
  cursor: "Rotate the deploy keys",
  codex: "Bump Node to 24 across services",
  devin: "Webhook retries fire twice for refunds",
  hoplite: "Install the Avazal bot in Slack",
  mcp: "Fix CVE-2026-4411 in acme/web",
  none: "Re-send the November Northwind invoices",
  pending: "Write the 3.2 release notes",
};
const ITEM = {
  ada: "Rec003",
  mcp: "Rec002",
  none: "Rec008",
};

const capture = async (page: Page, info: TestInfo, name: string) => {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ animations: "disabled", path });
  await info.attach(name, { path, contentType: "image/png" });
};

const row = (page: Page, title: string) =>
  page.locator(ROW).filter({ hasText: title });

const cell = (page: Page, title: string) =>
  row(page, title).locator(CELL).first();

const stateOf = (page: Page, title: string) =>
  row(page, title).locator('[data-design="agent-state"]');

const open = async (page: Page, board: string, item?: string) => {
  await page.goto(
    `${SHEET}?board=${board}${item === undefined ? "" : `&item=F0TODOSHEET:${item}`}`
  );
  await expect(page.getByText(FIELDS.devin).first()).toBeVisible({
    timeout: 60_000,
  });
  await expectHydrated(page.getByRole("button", { name: "Display" }));
};

const menuItem = (page: Page, name: string) =>
  page.getByRole("menuitemcheckbox", { name });

const selfClaim = (page: Page, itemId: string, claim: "me" | null) =>
  page.evaluate(
    ([id, value]) => {
      const hook: unknown = Reflect.get(window, "todoSheetAgent");
      if (typeof hook === "function") {
        hook(id, value);
      }
    },
    [itemId, claim] as const
  );

test.use({ viewport: { width: 1440, height: 900 } });

for (const theme of ["light", "dark"]) {
  test.describe(`agent field in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
    });

    test("the column shows every state and the hover card names the agent", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      await expect(
        page.getByRole("button", { name: "Agent field", exact: true })
      ).toBeVisible();
      await expect(stateOf(page, FIELDS.devin)).toHaveAttribute(
        "data-state",
        "working"
      );
      await expect(stateOf(page, FIELDS.devin)).toHaveText("");
      await expect(row(page, FIELDS.mcp)).toContainText("#1486");
      await expect(row(page, FIELDS.ada)).toContainText("Needs you");
      await expect(row(page, FIELDS.codex)).toContainText("Merged");
      await expect(row(page, FIELDS.cursor)).toContainText("Failed");
      await expect(row(page, FIELDS.pending)).toContainText("Pending");
      await expect(row(page, FIELDS.hoplite)).toContainText("Stale");
      await expect(stateOf(page, FIELDS.none)).toHaveCount(0);
      await capture(page, info, `06.1-agent-column-${theme}`);

      await cell(page, FIELDS.ada).hover();
      const card = page.locator('[data-design="agent-summary"]');
      await expect(card).toContainText("Ada · Captain");
      await expect(card).toContainText("via Priya Raman · linked from run");
      await expect(card).toContainText("Capy");
      await expect(card).toContainText("Ada · 3 crew");
      await expect(card).toContainText("acme/web");
      await capture(page, info, `06.7-agent-hover-${theme}`);
    });

    test("pick from a cell, then clear with Automatic", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      await cell(page, FIELDS.none).click();
      await expect(page.getByRole("menu")).toContainText("Automatic");
      await expect(page.getByRole("menu")).toContainText("Capy");
      await expect(page.getByRole("menu")).toContainText("Claude Code");
      await capture(page, info, `06.6-pick-agent-${theme}`);
      await menuItem(page, "Codex").click();
      await expect(row(page, FIELDS.none)).toContainText("Codex");
      await expect(stateOf(page, FIELDS.none)).toHaveAttribute(
        "data-state",
        "pending"
      );

      await cell(page, FIELDS.none).click();
      await menuItem(page, "Automatic").click();
      await expect(stateOf(page, FIELDS.none)).toHaveCount(0);
    });

    test("the item pane shows the claim, its history, and changes agent", async ({
      page,
    }, info) => {
      await open(page, "agent-field", ITEM.ada);
      const pane = page.locator(PANE);
      await expect(pane).toContainText("Ada · Captain");
      await expect(pane).toContainText("Needs you");
      await expect(pane).toContainText("via Priya Raman · linked from run");
      await expect(pane.getByRole("link", { name: "Open run" })).toBeVisible();
      await capture(page, info, `06.2-item-pane-${theme}`);
      await pane.getByRole("button", { name: "History · 2 agents" }).click();
      await expect(page.getByText("Devin").last()).toBeVisible();
      await page.keyboard.press("Escape");

      await pane.locator(PICK).click();
      await menuItem(page, "Cursor").click();
      await expect(pane).toContainText("Cursor");
      await expect(pane).toContainText("Picked by Charlie Lamb");
      await expect(pane).toContainText("History · 3 agents");
    });

    test("an empty pane offers Pick an agent", async ({ page }) => {
      await open(page, "agent-field", ITEM.none);
      const pane = page.locator(PANE);
      await pane.getByRole("button", { name: "Pick an agent" }).click();
      await menuItem(page, "Devin").click();
      await expect(pane).toContainText("Devin");
      await expect(pane).toContainText("Picked by Charlie Lamb");
    });

    test("an agent's own claim names who it was set for", async ({
      page,
    }, info) => {
      await open(page, "agent-field", ITEM.mcp);
      await expect(page.locator(PANE)).toContainText(
        "Set by Claude via MCP · for Priya Raman"
      );
      await capture(page, info, `06.9-set-by-mcp-${theme}`);
    });

    test("an agent claims an item and ends its claim", async ({ page }) => {
      await open(page, "agent-field");
      await selfClaim(page, ITEM.none, "me");
      await expect(row(page, FIELDS.none)).toContainText("Claude");
      await expect(stateOf(page, FIELDS.none)).toHaveAttribute(
        "data-state",
        "working"
      );
      await selfClaim(page, ITEM.none, null);
      await expect(stateOf(page, FIELDS.none)).toHaveCount(0);
    });

    test("filter by harness, state and delegated by me", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      await page.getByRole("button", { name: "Filter", exact: true }).click();
      const root = page.getByRole("menuitem", { name: "Agent", exact: true });
      await expect(
        page.getByRole("menuitem", { name: "Agent state", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("menuitem", { name: "Agent project", exact: true })
      ).toBeVisible();
      await root.hover();
      await expect(menuItem(page, "Delegated by me")).toBeVisible();
      await expect(menuItem(page, "Capy")).toBeVisible();
      await expect(menuItem(page, "Ada")).toContainText("Captain");
      await capture(page, info, `06.5-filter-by-agent-${theme}`);

      await menuItem(page, "Codex").first().click();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await expect(row(page, FIELDS.codex)).toBeVisible();
      await expect(row(page, FIELDS.devin)).toHaveCount(0);
      await page.getByRole("button", { name: "Agent values, Codex" }).click();
      await menuItem(page, "Codex").first().click();
      await menuItem(page, "Delegated by me").click();
      await page.keyboard.press("Escape");
      await expect(row(page, FIELDS.devin)).toBeVisible();
      await expect(row(page, FIELDS.pending)).toBeVisible();
      await expect(row(page, FIELDS.ada)).toHaveCount(0);
    });

    test("filter by agent state", async ({ page }) => {
      await open(page, "agent-field");
      await page.getByRole("button", { name: "Filter", exact: true }).click();
      await page
        .getByRole("menuitem", { name: "Agent state", exact: true })
        .hover();
      await menuItem(page, "Needs you").click();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await expect(row(page, FIELDS.ada)).toBeVisible();
      await expect(row(page, FIELDS.devin)).toHaveCount(0);
    });

    test("group by captain and by state", async ({ page }, info) => {
      await open(page, "agent-field");
      await page.getByRole("button", { name: "Display" }).click();
      await page.getByRole("button", { name: "Grouping, No grouping" }).click();
      await page
        .getByRole("menuitemcheckbox", { name: "Agent · Captain" })
        .click();
      const menu = page.locator('[data-design="todo-display-menu"]');
      await expect(async () => {
        await page.keyboard.press("Escape");
        await expect(menu).toBeHidden({ timeout: 500 });
      }).toPass();
      const groups = page.locator(GROUP);
      await expect(groups.filter({ hasText: "Ada" })).toContainText(
        "Capy · acme/web"
      );
      await expect(groups.filter({ hasText: "No agent" })).toContainText("3");
      await capture(page, info, `06.8-group-by-level-${theme}`);

      await page.getByRole("button", { name: "Display" }).click();
      await page
        .getByRole("button", { name: "Grouping, Agent · Captain" })
        .click();
      await page
        .getByRole("menuitemcheckbox", { name: "Agent · State" })
        .click();
      await expect(groups.filter({ hasText: "Needs you" })).toBeVisible();
    });

    test("board lanes by state and list grouped by agent", async ({
      page,
    }, info) => {
      await open(page, "agent-field-board");
      await expect(
        page.getByRole("region", { name: "Needs you" })
      ).toBeVisible();
      await capture(page, info, `06.3-board-by-state-${theme}`);
      await open(page, "agent-field-list");
      await expect(
        page.locator(GROUP).filter({ hasText: "Ada" })
      ).toBeVisible();
      await capture(page, info, `06.4-list-by-agent-${theme}`);
    });

    test("a list takes one Agent field", async ({ page }) => {
      await open(page, "agent-field");
      await page.locator('[data-design="todo-add-field"]').click();
      const agent = page.getByRole("menuitem", { name: "Agent" });
      await expect(agent).toHaveAttribute("aria-disabled", "true");
      await page
        .locator("[data-base-ui-tooltip-trigger]", { has: agent })
        .hover();
      await expect(
        page
          .locator("[data-open]")
          .getByText("This list already has an Agent field", { exact: true })
      ).toBeVisible();
    });
  });
}
