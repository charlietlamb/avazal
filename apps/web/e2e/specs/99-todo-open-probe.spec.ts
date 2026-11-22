import { writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { BUSY, observe } from "../../scripts/perf/probe";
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

const RUNS = 6;
const TODO_ITEMS = 60;
let generalUrl = "";
const out: string[] = [];

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: "serial" });

const sidebar = (page: Page, name: RegExp) =>
  page.locator("[data-design=chat-sidebar]").getByRole("link", { name });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 6);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: 8 });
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
    const { rows } = (await response.json()) as {
      rows: { conversation: { externalId: string; id: string } }[];
    };
    const general = rows.find(
      (row) => row.conversation.externalId === SLACK.general
    );
    expect(general).toBeDefined();
    generalUrl = `/chat?workspace=${workspaceId}&conversation=${general?.conversation.id}`;
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
  await slackControl("/latency", { apiMs: 250, fileMs: 0 });
});

test.afterAll(async ({ browser }) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await disconnectSlack(browser);
  writeFileSync(process.env.PROBE_OUT ?? "/tmp/probe.txt", out.join("\n"));
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(observe);
  await recordRenders(page);
});

let session: Awaited<
  ReturnType<ReturnType<Page["context"]>["newCDPSession"]>
> | null = null;
const metrics = async (page: Page) => {
  if (session === null) {
    session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
  }
  const { metrics: list } = await session.send("Performance.getMetrics");
  const get = (name: string) =>
    Math.round(
      (list.find((metric) => metric.name === name)?.value ?? 0) * 1000
    );
  return {
    script: get("ScriptDuration"),
    style: get("RecalcStyleDuration"),
    layout: get("LayoutDuration"),
  };
};

const measure = async (
  page: Page,
  action: string,
  act: () => Promise<unknown>,
  target: { selector: string; text?: string }
) => {
  await settle(page);
  await page.evaluate(({ target, busy }) => window.__perfArm(target, busy), {
    target,
    busy: BUSY,
  });
  await takeRenders(page);
  const before = await metrics(page);
  await act();
  await page.waitForFunction(() => window.__perfRun?.paintAt != null);
  const run = await page.evaluate(() => {
    window.__perfStop();
    return window.__perfRun;
  });
  const after = await metrics(page);
  const counts = await takeRenders(page);
  const renders = `${totalRenders(counts)} ${Object.entries(counts)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([name, count]) => `${name}×${count}`)
    .join(" ")}`;
  await settle(page);
  const settled = await metrics(page);
  const line = [
    action,
    Math.round((run?.paintAt ?? 0) - (run?.inputAt ?? 0)),
    renders,
    `script ${after.script - before.script}`,
    `style ${after.style - before.style}`,
    `layout ${after.layout - before.layout}`,
    `afterPaintScript ${settled.script - after.script}`,
    `rows ${await page.locator("[data-design=todo-row]").count()}`,
  ].join("\t");
  out.push(line);
  console.log(line);
};

for (const cap of (process.env.PROBE_CAPS ?? "32").split(",")) {
test(`todo open probe cap ${cap}`, async ({ page }) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 4);
  session = null;
  out.push(`cap ${cap}`);
  await page.addInitScript((value) => {
    (window as { __firstScreen?: number }).__firstScreen = Number(value);
  }, cap);
  await page.goto(generalUrl);
  await expect(
    page.locator('[data-pane-card="main"] [role=textbox]')
  ).toBeVisible({ timeout: 20_000 });
  const tab = page
    .getByRole("navigation", { name: "Conversation tabs" })
    .getByRole("link", { name: /^Todo/ });
  for (let run = 0; run < RUNS; run += 1) {
    await measure(page, "open Todo tab", () => tab.click(), {
      selector: '[data-design="todo-row"]',
    });
    await measure(
      page,
      "split pane",
      () => sidebar(page, /^team-4( \d+)?$/).click({ modifiers: ["Alt"] }),
      { selector: "[data-pane-surface] [data-pane-title]", text: "team-4" }
    );
    await page
      .locator("[data-pane-surface]")
      .filter({ hasText: "team-4" })
      .getByRole("button", { name: "Close pane" })
      .click();
    await sidebar(page, /^general\b/).click();
    await expect(
      page.locator('[data-pane-card="main"] [role=textbox]')
    ).toBeVisible();
  }
});
}
