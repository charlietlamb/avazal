import { writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { BUSY, observe, type Target } from "../../scripts/perf/probe";
import { CHAT_STATE, prepareChat } from "../chat";
import { settle } from "../layout-shift";
import { recordRenders, takeRenders, totalRenders } from "../render-probe";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const SLACK_API_MS = 250;
const CHANNELS = 32;
const TODO_ITEMS = 60;
const PAINT_BUDGET_MS = 100;
const RELOAD_BUDGET_MS = 1000;
const STEP_MS = 10_000;
const PRODUCTION = process.env.E2E_WEB_MODE === "production";
const REPORT = process.env.SHELL_LATENCY_OUT;
const TOP_COMPONENTS = 8;
const GENERAL = /^general\b/;
const DM = /Bob Baker/;
const TODO_TAB = /^Todo/;
const MAIN_CARD = '[data-pane-card="main"]';
const COMPOSER = `${MAIN_CARD} [role=textbox]`;
const CHAT_SIDEBAR = "[data-design=chat-sidebar]";
const PALETTE_ROW = "[role=dialog] [role=option]";
const PALETTE_LIST = "[role=dialog] [role=listbox]";

const team = (index: number) => new RegExp(`^team-${index}( \\d+)?$`);

interface Sample {
  readonly action: string;
  readonly ms: number;
  readonly renders: number;
  readonly top: string;
}

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

interface Step {
  readonly act: (page: Page) => Promise<unknown>;
  readonly action: string;
  readonly prepare?: (page: Page) => Promise<unknown>;
  readonly target: Target;
}

const samples: Sample[] = [];
let generalUrl = "";

test.use({
  storageState: CHAT_STATE,
  viewport: { width: 1440, height: 900 },
  actionTimeout: STEP_MS,
});
test.describe.configure({ mode: "serial" });

const sidebarLink = (page: Page, name: RegExp) =>
  page.locator(CHAT_SIDEBAR).getByRole("link", { name });
const rail = (page: Page, label: string) =>
  page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: new RegExp(`^${label}\\b`) });
const press =
  (...keys: readonly string[]) =>
  async (page: Page) => {
    for (const key of keys) {
      await page.keyboard.press(key);
    }
  };

const topRenders = (renders: Record<string, number>) =>
  Object.entries(renders)
    .toSorted((left, right) => right[1] - left[1])
    .slice(0, TOP_COMPONENTS)
    .map(([name, count]) => `${name}×${count}`)
    .join(" ");

const record = (sample: Sample) => {
  samples.push(sample);
  console.log(
    `${sample.action}: ${sample.ms}ms, ${sample.renders} renders (${sample.top})`
  );
};

const measure = async (page: Page, { act, action, prepare, target }: Step) => {
  await prepare?.(page);
  await settle(page);
  await page.evaluate(({ target, busy }) => window.__perfArm(target, busy), {
    target,
    busy: BUSY,
  });
  await takeRenders(page);
  await act(page);
  await page.waitForFunction(() => window.__perfRun?.paintAt != null, null, {
    timeout: STEP_MS,
  });
  const run = await page.evaluate(() => {
    window.__perfStop();
    return window.__perfRun;
  });
  const renders = await takeRenders(page);
  record({
    action,
    ms: Math.round((run?.paintAt ?? 0) - (run?.inputAt ?? 0)),
    renders: totalRenders(renders),
    top: topRenders(renders),
  });
  if (PRODUCTION) {
    expect
      .soft(samples.at(-1)?.ms, `${action} input→paint`)
      .toBeLessThan(PAINT_BUDGET_MS);
  }
};

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(SYNC_TIMEOUT_MS * 6);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: CHANNELS });
  const todo = await slackControl<{ readonly id: string }>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
      { id: "Col2", name: "Assignee", type: "todo_assignee" },
    ],
    items: Array.from({ length: TODO_ITEMS }, (_, index) => ({
      fields: {
        Col0: { text: `Backlog item ${index + 1}` },
        Col1: { checkbox: index % 4 === 0 },
        Col2: { user: [index % 2 === 0 ? SLACK.alice : SLACK.bob] },
      },
    })),
  });
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: todo.id,
    label: "Todo",
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  await page.request.put(`/v1/chat/workspaces/${workspaceId}/import`, {
    data: { mode: "all" },
  });
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const { rows }: SidebarPage = await response.json();
    const general = rows.find(
      (row) => row.conversation.externalId === SLACK.general
    );
    expect(rows.length).toBeGreaterThan(CHANNELS);
    generalUrl = `/chat?workspace=${workspaceId}&conversation=${general?.conversation.id}`;
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.goto(generalUrl);
  await expect(sidebarLink(page, team(CHANNELS))).toBeAttached({
    timeout: SYNC_TIMEOUT_MS,
  });
  await context.close();
  await slackControl("/latency", { apiMs: SLACK_API_MS, fileMs: 0 });
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL === undefined) {
    return;
  }
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await disconnectSlack(browser);
  if (REPORT) {
    writeFileSync(REPORT, JSON.stringify(samples, null, 2));
  }
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(observe);
  await recordRenders(page);
});

test("cold start and reload paint the sidebar from cache", async ({ page }) => {
  for (const action of ["cold start", "warm reload"]) {
    await page.goto(generalUrl, { waitUntil: "commit" });
    const handle = await page.waitForFunction(
      (selector) =>
        document.querySelector(selector) !== null && performance.now(),
      `${CHAT_SIDEBAR} a`,
      { polling: "raf", timeout: SYNC_TIMEOUT_MS }
    );
    const renders = await takeRenders(page);
    record({
      action,
      ms: Math.round((await handle.jsonValue()) as number),
      renders: totalRenders(renders),
      top: topRenders(renders),
    });
    await settle(page);
  }
  if (PRODUCTION) {
    expect(samples.at(-1)?.ms, "warm reload → sidebar").toBeLessThan(
      RELOAD_BUDGET_MS
    );
  }
});

test("every shell action paints within budget", async ({ page }) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 4);
  await page.goto(generalUrl);
  await expect(page.locator(COMPOSER)).toBeVisible({ timeout: STEP_MS });
  const dark = await page.evaluate(() =>
    document.documentElement.classList.contains("dark")
  );
  const steps: readonly Step[] = [
    {
      action: "sidebar → channel",
      act: (page) => sidebarLink(page, team(3)).click(),
      target: { selector: MAIN_CARD, text: "team-3" },
    },
    {
      action: "sidebar → DM",
      act: (page) => sidebarLink(page, DM).click(),
      target: { selector: COMPOSER },
    },
    {
      action: "sidebar → general",
      act: (page) => sidebarLink(page, GENERAL).click(),
      target: { selector: MAIN_CARD, text: "general" },
    },
    {
      action: "open Todo tab",
      act: (page) =>
        page
          .getByRole("navigation", { name: "Conversation tabs" })
          .getByRole("link", { name: TODO_TAB })
          .click(),
      target: { selector: '[data-design="todo-row"]' },
    },
    {
      action: "⌥-click → split pane",
      act: (page) => sidebarLink(page, team(4)).click({ modifiers: ["Alt"] }),
      target: {
        selector: "[data-pane-surface] [data-pane-title]",
        text: "team-4",
      },
    },
    {
      action: "close split pane",
      act: (page) =>
        page
          .locator("[data-pane-surface]")
          .filter({ hasText: "team-4" })
          .getByRole("button", { name: "Close pane" })
          .click(),
      target: {
        selector:
          "[data-pane-grid]:not(:has([data-pane-surface] [data-pane-title]))",
        committed: true,
      },
    },
    {
      action: "rail → Notifications",
      act: (page) => rail(page, "Notifications").click(),
      target: { selector: "nav[aria-label=Notifications]" },
    },
    {
      action: "rail → Email",
      act: (page) => rail(page, "Email").click(),
      target: { selector: "ul[data-view]" },
    },
    {
      action: "rail → Calendar",
      act: (page) => rail(page, "Calendar").click(),
      target: { selector: "[data-week-view]" },
    },
    {
      action: "rail → Home",
      act: (page) => rail(page, "Home").click(),
      target: { selector: COMPOSER },
    },
    {
      action: "⌘, → settings",
      act: press("ControlOrMeta+,"),
      target: { selector: "[data-design=settings-sidebar]" },
    },
    {
      action: "settings → Home",
      act: (page) => rail(page, "Home").click(),
      target: { selector: COMPOSER },
    },
    {
      action: "⌘K open",
      act: press("ControlOrMeta+k"),
      target: { selector: PALETTE_ROW },
    },
    {
      action: "⌘K first keystroke",
      act: press("t"),
      target: { selector: PALETTE_LIST },
    },
    {
      action: "⌘K next keystroke",
      prepare: (page) => page.keyboard.type("eam-"),
      act: press("2"),
      target: { selector: PALETTE_LIST },
    },
    {
      action: "⌘K Enter → channel",
      act: press("Enter"),
      target: { selector: MAIN_CARD, text: "team-2" },
    },
    {
      action: "open search",
      act: (page) =>
        page
          .locator(CHAT_SIDEBAR)
          .getByRole("button", { name: "Search" })
          .click(),
      target: { selector: "input[aria-label=Search]" },
    },
    {
      action: "search Enter → results",
      act: async (page) => {
        await page.keyboard.type("team");
        await page.keyboard.press("Enter");
      },
      target: { selector: MAIN_CARD, text: "results" },
    },
    {
      action: "g m → Email",
      act: async (page) => {
        await page.evaluate(() =>
          (document.activeElement as HTMLElement | null)?.blur()
        );
        await press("g", "m")(page);
      },
      target: { selector: "ul[data-view]" },
    },
    {
      action: "g s → Slack",
      act: press("g", "s"),
      target: { selector: CHAT_SIDEBAR },
    },
    {
      action: "⌘B hide sidebar",
      act: press("ControlOrMeta+b"),
      target: { selector: '[data-slot="sidebar"][data-state="collapsed"]' },
    },
    {
      action: "⌘B show sidebar",
      act: press("ControlOrMeta+b"),
      target: { selector: '[data-slot="sidebar"][data-state="expanded"]' },
    },
    {
      action: "theme toggle",
      act: (page) =>
        page
          .getByRole("navigation", { name: "Apps" })
          .getByRole("button", { name: "Toggle theme" })
          .click(),
      target: { selector: dark ? "html.light" : "html.dark" },
    },
  ];
  for (const step of steps) {
    await test.step(step.action, () => measure(page, step));
  }
});
