import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const RUN_LINK = /run=arun_/;
const CHECKOUT_RUN = "/w/agents?run=arun_checkout";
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
const CAPY = /^Capy/;
const LINK_THREAD = /^Link existing thread/;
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

const agentOf = (page: Page, title: string) =>
  cell(page, title).locator('[data-design="agent-cell"]');

const agentName = (page: Page, title: string, name: string) =>
  agentOf(page, title).getByText(name, { exact: true });

const chooseAgent = (page: Page) =>
  page.getByRole("button", { name: "Choose agent", exact: true }).click();

const pickerOpened = (page: Page) =>
  expect(page.getByRole("menu")).toBeVisible();

const confirm = (page: Page, name: string) =>
  page
    .getByRole("dialog", { name: "Agent handoff" })
    .getByRole("button", { name, exact: true })
    .click();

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

const chooseAdaAndStart = async (page: Page) => {
  await pickerOpened(page);
  const search = page.getByRole("textbox", {
    name: "Agent, captain or project…",
  });
  await search.fill("Ada");
  await expect(menuItem(page, "Ada").first()).toBeVisible();
  await search.press("Enter");
  await page.getByRole("radio", { name: "Start" }).click();
  await confirm(page, "Assign & start");
};

const holdStart = async (page: Page) => {
  const requested = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<string | null>();
  let attempts = 0;
  await page.exposeFunction("replyToFixtureStart", () => {
    attempts += 1;
    requested.resolve();
    return attempts === 1 ? reply.promise : null;
  });
  await page.evaluate(() => {
    const hook: unknown = Reflect.get(window, "todoSheetBeforeStart");
    if (typeof hook !== "function") {
      throw new Error("Todo start fixture is not ready");
    }
    hook(Reflect.get(window, "replyToFixtureStart"));
  });
  return {
    requested: requested.promise,
    release: reply.resolve,
    attempts: () => attempts,
  };
};

test.use({ viewport: { width: 1440, height: 900 } });

for (const theme of ["light", "dark"]) {
  test.describe(`agent field in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
    });

    test("the column shows identities without run state", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      await expect(
        page.getByRole("button", { name: "Agent field", exact: true })
      ).toBeVisible();
      await expect(agentName(page, FIELDS.ada, "Ada")).toBeVisible();
      await expect(agentName(page, FIELDS.codex, "Codex")).toBeVisible();
      await expect(agentName(page, FIELDS.cursor, "Cursor")).toBeVisible();
      await expect(agentName(page, FIELDS.devin, "Devin")).toBeVisible();
      await expect(agentName(page, FIELDS.hoplite, "Hoplite")).toBeVisible();
      await expect(agentOf(page, FIELDS.none)).toHaveCount(0);
      await capture(page, info, `06.1-agent-column-${theme}`);
    });

    test("pick from a cell, then clear with Automatic", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      await cell(page, FIELDS.none).click();
      await pickerOpened(page);
      await expect(page.getByRole("menu")).toContainText("Automatic");
      await expect(page.getByRole("menu")).toContainText("Capy");
      await expect(page.getByRole("menu")).toContainText("Claude Code");
      await capture(page, info, `06.6-pick-agent-${theme}`);
      await menuItem(page, "Codex").click();
      await expect(agentOf(page, FIELDS.none)).toHaveCount(0);
      await expect(page.getByRole("radio", { name: "Inform" })).toBeDisabled();
      await expect(page.getByRole("radio", { name: "Start" })).toBeDisabled();
      await confirm(page, "Assign agent");
      await expect(agentName(page, FIELDS.none, "Codex")).toBeVisible();

      await cell(page, FIELDS.none).click();
      await expect(
        page.getByRole("dialog", { name: "Agent handoff" })
      ).toBeVisible();
      await expect(page.getByRole("menu")).toBeHidden();
      await chooseAgent(page);
      await menuItem(page, "Automatic").click();
      await confirm(page, "Clear agent");
      await expect(agentOf(page, FIELDS.none)).toHaveCount(0);
    });

    test("link an existing Capy thread", async ({ page }, info) => {
      await open(page, "agent-field");
      await cell(page, FIELDS.none).click();
      await pickerOpened(page);
      await page.getByRole("menuitem", { name: CAPY }).hover();
      await page.getByRole("menuitem", { name: LINK_THREAD }).hover();
      const thread = menuItem(page, "Fix the login redirect loop");
      await expect(thread).toContainText("Working");
      await expect(menuItem(page, "Billing page copy pass")).toContainText(
        "Done"
      );
      await capture(page, info, `capy-threads-${theme}`);
      await thread.click();
      const handoff = page.getByRole("dialog", { name: "Agent handoff" });
      await expect(handoff).toContainText(
        "Links this thread. Nothing is sent to it."
      );
      await expect(
        handoff.getByRole("radio", { name: "Start" })
      ).toBeDisabled();
      await expect(handoff).toHaveCSS("height", "176px");
      await capture(page, info, `capy-link-${theme}`);
      const status = row(page, FIELDS.none).locator(
        '[data-design="todo-title"] [data-todo-status]'
      );
      await expect(status).toHaveAttribute("data-todo-status", "todo");
      await confirm(page, "Link thread");
      await expect(agentName(page, FIELDS.none, "Ada")).toBeVisible();
      await expect(status).toHaveAttribute("data-todo-status", "doing");
      await capture(page, info, `capy-linked-in-progress-${theme}`);
      await cell(page, FIELDS.none).click();
      await expect(handoff).toContainText("Run in progress");
      await expect(
        handoff.getByRole("link", { name: "Open run" })
      ).toBeVisible();
    });

    test("search finds a thread by its title, not its captain", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      await cell(page, FIELDS.none).click();
      await pickerOpened(page);
      const search = page.getByRole("textbox", {
        name: "Agent, captain or project…",
      });
      const thread = menuItem(page, "Fix the login redirect loop");
      await search.fill("Ada");
      await expect(menuItem(page, "Ada").first()).toBeVisible();
      await expect(thread).toHaveCount(0);
      await search.fill("redirect login");
      await expect(thread).toContainText("Working");
      await expect(menuItem(page, "Ada")).toHaveCount(0);
      await expect(menuItem(page, "Billing page copy pass")).toHaveCount(0);
      await capture(page, info, `capy-thread-search-${theme}`);
    });

    test("start a Capy thread without a captain", async ({ page }, info) => {
      await open(page, "agent-field");
      await cell(page, FIELDS.none).click();
      await pickerOpened(page);
      await page.getByRole("menuitem", { name: CAPY }).hover();
      const solo = menuItem(page, "acme/web No captain");
      await expect(solo).toBeVisible();
      await capture(page, info, `capy-no-captain-${theme}`);
      await solo.click();
      const handoff = page.getByRole("dialog", { name: "Agent handoff" });
      await expect(
        handoff.getByRole("radio", { name: "Inform" })
      ).toBeDisabled();
      await handoff.getByRole("radio", { name: "Start" }).click();
      await expect(handoff).toContainText("Starts work now · 1 run");
      await capture(page, info, `capy-no-captain-start-${theme}`);
      await confirm(page, "Assign & start");
      await expect(agentName(page, FIELDS.none, "Capy")).toBeVisible();
      await cell(page, FIELDS.none).click();
      await expect(handoff).toContainText("Run in progress");
    });

    test("captain handoff modes stay a draft until explicit confirmation", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      const assignedRow = row(page, FIELDS.none);
      const titleStatus = assignedRow.locator(
        '[data-design="todo-title"] [data-todo-status]'
      );
      await expect(titleStatus).toHaveAttribute("data-todo-status", "todo");
      const trigger = cell(page, FIELDS.none);
      await trigger.click();
      await pickerOpened(page);
      const search = page.getByRole("textbox", {
        name: "Agent, captain or project…",
      });
      await search.fill("Ada");
      await search.press("Enter");
      const handoff = page.getByRole("dialog", { name: "Agent handoff" });
      await expect(
        handoff.getByRole("radio", { name: "Inform" })
      ).toBeChecked();
      await expect(handoff).toContainText(
        "Ada sees this next session. No run starts."
      );
      const selector = handoff.getByRole("button", { name: "Choose agent" });
      const modes = handoff.getByRole("radiogroup");
      await expect(selector).toHaveCSS("width", "310px");
      await expect(selector).toHaveCSS("height", "32px");
      await expect(modes).toHaveCSS("width", "310px");
      await expect(modes).toHaveCSS("height", "30px");
      await expect(handoff).toHaveCSS("width", "332px");
      await expect(handoff).toHaveCSS("height", "176px");
      await expect(
        handoff.getByRole("button", { name: "Assign & inform" })
      ).toHaveCSS("height", "28px");
      await capture(page, info, `captain-inform-${theme}`);
      const inform = modes.getByRole("radio", { name: "Inform" });
      await inform.focus();
      await inform.press("ArrowRight");
      await expect(modes.getByRole("radio", { name: "Start" })).toBeChecked();
      await expect(handoff).toContainText("Starts work now · 1 run");
      const start = handoff.getByRole("button", { name: "Assign & start" });
      await expect(start).toBeEnabled();
      await expect(start).toHaveCSS("width", "310px");
      expect(
        await start.evaluate((button) => {
          const dialog = button.closest('[role="dialog"]');
          return (
            (dialog?.getBoundingClientRect().bottom ?? 0) -
            button.getBoundingClientRect().bottom
          );
        })
      ).toBeCloseTo(10, 0);
      await page.mouse.move(0, 0);
      const { backgroundColor, color } = await start.evaluate((button) => {
        const style = getComputedStyle(button);
        return { backgroundColor: style.backgroundColor, color: style.color };
      });
      await start.hover();
      await expect(start).not.toHaveCSS("background-color", backgroundColor);
      await expect(start).toHaveCSS("color", color);
      await capture(page, info, `captain-start-${theme}`);
      await handoff.getByRole("radio", { name: "Assign" }).click();
      await expect(handoff).toContainText(
        "No context is sent and no run starts."
      );
      await capture(page, info, `captain-assign-${theme}`);
      await expect(agentOf(page, FIELDS.none)).toHaveCount(0);
      await selector.click();
      await expect(search).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(search).toBeHidden();
      await expect(selector).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await expect(agentOf(page, FIELDS.none)).toHaveCount(0);
      await trigger.press("Enter");
      await chooseAgent(page);
      await search.fill("Ada");
      await search.press("Enter");
      await handoff.getByRole("button", { name: "Instructions" }).click();
      const note = handoff.getByRole("textbox", { name: "Instructions" });
      await expect(note).toBeFocused();
      await note.fill("Keep it to the invoices in the November batch.");
      await capture(page, info, `captain-inform-instructions-${theme}`);
      const key = await handoff
        .getByRole("button", { name: "Assign & inform" })
        .getAttribute("aria-keyshortcuts");
      await page.keyboard.press(
        key?.startsWith("Meta") ? "Meta+Enter" : "Control+Enter"
      );
      await expect(handoff).toBeHidden();
      await expect(agentName(page, FIELDS.none, "Ada")).toBeVisible();
      await assignedRow.getByRole("button", { name: FIELDS.none }).click();
      const pane = page.locator(PANE);
      await expect(pane.locator('[data-design="agent-state"]')).toHaveText(
        "Queued"
      );
      await expect(pane.getByRole("link", { name: "Open run" })).toHaveCount(0);
      await capture(page, info, `captain-queued-${theme}`);
      await pane.locator(PICK).click();
      await expect(note).toHaveValue(
        "Keep it to the invoices in the November batch."
      );
      await handoff.getByRole("radio", { name: "Assign" }).click();
      await expect(note).toBeHidden();
      await expect(handoff).toContainText("Withdraws the queued handoff.");
      await confirm(page, "Assign agent");
      await expect(pane.locator('[data-design="agent-state"]')).toHaveText(
        "Assigned"
      );
      await expect(pane.getByRole("link", { name: "Open run" })).toHaveCount(0);
      await pane.locator(PICK).click();
      await handoff.getByRole("radio", { name: "Start" }).click();
      await handoff.getByRole("button", { name: "Instructions" }).click();
      await expect(note).toBeFocused();
      await note.fill("Open a draft PR and ask before touching billing.");
      await capture(page, info, `captain-start-instructions-${theme}`);
      await confirm(page, "Assign & start");
      await expect(pane.getByRole("img", { name: "Working" })).toBeVisible();
      await expect(
        pane.getByRole("link", { name: "Open run" })
      ).toHaveAttribute("href", RUN_LINK);
      await expect(assignedRow).toContainText("Charlie Lamb");
      await expect(titleStatus).toHaveAttribute("data-todo-status", "doing");
      await expect(
        page.locator('[data-design="todo-pane-title"] [data-todo-status]')
      ).toHaveAttribute("data-todo-status", "doing");
      await capture(page, info, `captain-linked-run-${theme}`);
      await pane.locator(PICK).click();
      await expect(handoff).toContainText("Run in progress");
      await expect(handoff.getByRole("button")).toHaveCount(0);
      await expect(
        handoff.getByRole("link", { name: "Open run" })
      ).toHaveAttribute("href", RUN_LINK);
      await capture(page, info, `active-run-after-start-${theme}`);
    });

    test("the item pane shows the active claim and its history", async ({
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
      const handoff = page.getByRole("dialog", { name: "Agent handoff" });
      await expect(handoff).toContainText("Ada");
      await expect(handoff).toContainText("acme/web");
      await expect(handoff).toContainText("Run in progress");
      await expect(handoff.getByRole("button")).toHaveCount(0);
      await expect(handoff.getByRole("radiogroup")).toHaveCount(0);
      const link = handoff.getByRole("link", { name: "Open run" });
      await expect(link).toHaveAttribute("href", CHECKOUT_RUN);
      await capture(page, info, `active-run-pane-${theme}`);
      await link.press("Escape");
      await expect(pane.locator(PICK)).toBeFocused();
      await pane.locator(PICK).press("Enter");
      await expect(link).toBeFocused();
      await link.press("Enter");
      await expect(page).toHaveURL(CHECKOUT_RUN);
    });

    test("the table shows Starting until the linked run is confirmed", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      const request = await holdStart(page);
      const trigger = cell(page, FIELDS.none);
      const handoff = page.getByRole("dialog", { name: "Agent handoff" });
      const link = handoff.getByRole("link", { name: "Open run" });
      const status = row(page, FIELDS.none).locator(
        '[data-design="todo-title"] [data-todo-status]'
      );

      await trigger.click();
      await chooseAdaAndStart(page);
      await request.requested;
      await expect(handoff).toHaveCount(0);
      await trigger.click();
      await expect(handoff.getByRole("status")).toHaveText("Starting");
      await expect(handoff.getByRole("radiogroup")).toHaveCount(0);
      await expect(handoff.getByRole("button")).toHaveCount(0);
      await expect(link).toHaveCount(0);
      await expect(status).toHaveAttribute("data-todo-status", "todo");
      await page.keyboard.press("Control+Enter");
      await page.keyboard.press("Meta+Enter");
      await expect(handoff.getByRole("status")).toHaveText("Starting");
      await capture(page, info, `table-starting-${theme}`);
      await page.keyboard.press("Escape");
      await expect(handoff).toHaveCount(0);

      await cell(page, FIELDS.codex).click();
      await expect(
        handoff.getByRole("radio", { name: "Assign" })
      ).toBeChecked();
      await expect(
        handoff.getByRole("button", { name: "Assign agent" })
      ).toBeEnabled();
      await page.keyboard.press("Escape");
      await expect(handoff).toHaveCount(0);
      await trigger.click();
      await expect(handoff.getByRole("status")).toHaveText("Starting");

      request.release(null);
      await expect(handoff).toContainText("Run in progress");
      await expect(handoff.getByRole("status")).toHaveCount(0);
      await expect(link).toHaveAttribute("href", RUN_LINK);
      await expect(status).toHaveAttribute("data-todo-status", "doing");
      expect(request.attempts()).toBe(1);
      await capture(page, info, `table-start-confirmed-${theme}`);
      const href = await link.getAttribute("href");
      await link.click();
      await expect(page).toHaveURL(href ?? "");
    });

    test("a rejected table start leaves the Todo unchanged and can be retried", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      const request = await holdStart(page);
      const trigger = cell(page, FIELDS.none);
      const handoff = page.getByRole("dialog", { name: "Agent handoff" });
      const link = handoff.getByRole("link", { name: "Open run" });
      const status = row(page, FIELDS.none).locator(
        '[data-design="todo-title"] [data-todo-status]'
      );
      const reason = "That captain is not available in the selected project.";

      await trigger.click();
      await chooseAdaAndStart(page);
      await request.requested;
      await expect(handoff).toBeHidden();
      await trigger.click();
      await expect(handoff.getByRole("status")).toHaveText("Starting");
      request.release(reason);

      await expect(page.locator('[data-design="todo-toast"]')).toContainText(
        reason
      );
      await expect(handoff.getByRole("status")).toHaveCount(0);
      await expect(link).toHaveCount(0);
      await expect(agentOf(page, FIELDS.none)).toHaveCount(0);
      await expect(status).toHaveAttribute("data-todo-status", "todo");
      await capture(page, info, `table-start-rejected-${theme}`);

      await chooseAgent(page);
      await chooseAdaAndStart(page);
      await expect(status).toHaveAttribute("data-todo-status", "doing");
      expect(request.attempts()).toBe(2);
    });

    test("the table opens the linked run without a second Start", async ({
      page,
    }, info) => {
      await open(page, "agent-field");
      const trigger = cell(page, FIELDS.ada);
      await trigger.click();
      const handoff = page.getByRole("dialog", { name: "Agent handoff" });
      const link = handoff.getByRole("link", { name: "Open run" });
      await expect(handoff).toContainText("Run in progress");
      await expect(handoff.getByRole("button")).toHaveCount(0);
      await expect(handoff.getByRole("radiogroup")).toHaveCount(0);
      await capture(page, info, `active-run-table-${theme}`);
      await link.click();
      await expect(page).toHaveURL(CHECKOUT_RUN);
    });

    test("the item pane can reassign after a run finishes", async ({
      page,
    }) => {
      await open(page, "agent-field", "Rec004");
      const pane = page.locator(PANE);
      await pane.locator(PICK).click();
      await chooseAgent(page);
      await menuItem(page, "Cursor").click();
      await confirm(page, "Assign agent");
      await expect(pane).toContainText("Cursor");
      await expect(pane).toContainText("Picked by Charlie Lamb");
      await expect(pane).toContainText("History · 1 agent");
    });

    test("an empty pane offers Pick an agent", async ({ page }) => {
      await open(page, "agent-field", ITEM.none);
      const pane = page.locator(PANE);
      await pane.getByRole("button", { name: "Pick an agent" }).click();
      await pickerOpened(page);
      await menuItem(page, "Devin").click();
      await confirm(page, "Assign agent");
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
      await expect(agentName(page, FIELDS.none, "Claude")).toBeVisible();
      await selfClaim(page, ITEM.none, null);
      await expect(agentOf(page, FIELDS.none)).toHaveCount(0);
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
