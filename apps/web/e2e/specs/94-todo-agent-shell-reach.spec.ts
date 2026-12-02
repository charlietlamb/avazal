import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const MAIN = '[data-pane-card="main"]';
const SCROLLER = `${MAIN} [data-design="todo-scroll"] table`;
const PRIORITY_CHOICE = /^(High|Medium|Low)$/;
const STANDARD_FIELDS = [
  { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
  { id: "Col2", name: "Assignee", type: "todo_assignee" },
  { id: "Col3", name: "Due date", type: "todo_due_date" },
  { id: "Col5", name: "Priority", type: "number" },
  { id: "Col4", name: "Message", type: "message" },
  { id: "Col7", name: "Context", type: "rich_text" },
];

let workspaceId = "";
let generalId = "";

const head = (page: Page, name: string) =>
  page.locator(MAIN).getByRole("button", {
    name: `${name} field`,
    exact: true,
  });

const capture = async (page: Page, info: TestInfo, name: string) => {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path, animations: "disabled" });
  await info.attach(name, { path, contentType: "image/png" });
};

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });

test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  test.setTimeout(240_000);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: 8 });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.ok()).toBe(true);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: {
      readonly rows: readonly {
        readonly conversation: {
          readonly externalId: string;
          readonly id: string;
        };
      }[];
    } = await response.json();
    generalId =
      sidebar.rows.find(
        (entry) => entry.conversation.externalId === SLACK.general
      )?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`production shell reaches the Agent cell with sidebar open in ${theme}`, async ({
    page,
  }, info) => {
    const list = await slackControl<{
      readonly id: string;
      readonly itemIds: readonly string[];
    }>("/list", {
      title: `Agent shell reach ${theme}`,
      user: SLACK.bob,
      schema: STANDARD_FIELDS,
      items: [
        {
          fields: {
            Col0: { text: "Reach the Agent column in the real shell" },
            Col1: { checkbox: false },
            Col2: { user: [SLACK.alice] },
            Col3: { date: ["2026-12-04"] },
            Col5: { number: [1] },
            Col7: { text: "All standard columns stay available" },
          },
        },
      ],
    });
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await page.goto(
      `/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${list.id}`
    );
    await expect(head(page, "Todo")).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    const sidebar = page.locator('[data-slot="sidebar"][data-state]');
    if ((await sidebar.getAttribute("data-state")) !== "expanded") {
      await page
        .getByRole("button", { name: "Toggle sidebar", exact: true })
        .click();
    }
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
    await expect(chatSidebar(page)).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Display", exact: true }).click();
    await page.locator('[data-design="todo-properties-add-field"]').click();
    await page.getByRole("menuitem", { name: "Agent", exact: true }).click();
    await page.getByLabel("Field name", { exact: true }).fill("Agent");
    await page.getByLabel("Field name", { exact: true }).press("Enter");
    await expect(page.locator('[data-design="field-form"]')).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.locator('[data-design="todo-display-menu"]')
    ).toBeHidden();
    for (const name of [
      "Assignee",
      "Due date",
      "Priority",
      "Message",
      "Context",
      "Agent",
    ]) {
      await expect(head(page, name)).toBeAttached();
    }
    const table = page.locator(SCROLLER);
    await table.evaluate((node) => {
      node.scrollLeft = 0;
    });
    await expect(head(page, "Agent")).not.toBeInViewport({ ratio: 1 });
    const title = page.locator(
      `${MAIN} [data-row="${list.itemIds[0]}"] [data-design="todo-title"]`
    );
    const titleBounds = await title.boundingBox();
    expect(titleBounds).not.toBeNull();
    await capture(page, info, `shell-agent-offscreen-${theme}`);
    await table.evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
    });
    await expect(head(page, "Agent")).toBeInViewport({ ratio: 1 });
    await expect(title).toBeInViewport({ ratio: 1 });
    expect(await title.boundingBox()).toEqual(titleBounds);
    await expect(chatSidebar(page)).toBeInViewport({ ratio: 1 });
    const agent = page
      .locator(`${MAIN} [data-row="${list.itemIds[0]}"] [data-cell*=":avz:"]`)
      .first();
    await expect(agent).toBeInViewport({ ratio: 1 });
    await capture(page, info, `shell-agent-reached-${theme}`);
    await agent.click();
    await page
      .getByRole("button", { name: "Choose agent", exact: true })
      .click();
    await expect(
      page.getByRole("menu").getByRole("menuitemcheckbox", {
        name: "Automatic No agent",
        exact: true,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", {
        name: "Agent, captain or project…",
        exact: true,
      })
    ).toBeVisible();
    expect(await title.boundingBox()).toEqual(titleBounds);
    await capture(page, info, `shell-agent-picker-${theme}`);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Agent handoff" })
    ).toBeHidden();
    await page.setViewportSize({ width: 1920, height: 900 });
    await table.evaluate((node) => {
      node.scrollLeft = 0;
    });
    for (const name of [
      "Todo",
      "Assignee",
      "Due date",
      "Priority",
      "Message",
      "Context",
      "Agent",
    ]) {
      await expect(head(page, name)).toBeInViewport({ ratio: 1 });
    }
    await expect(chatSidebar(page)).toBeInViewport({ ratio: 1 });
    await capture(page, info, `shell-wide-all-fields-${theme}`);
    const priority = page.locator(`[data-cell="${list.itemIds[0]}:Col5"]`);
    await expect(priority).toHaveText("High");
    await priority.click();
    const choices = page.getByRole("menu").getByRole("menuitemcheckbox", {
      name: PRIORITY_CHOICE,
    });
    await expect(choices).toHaveText(["High", "Medium", "Low"]);
    await expect(choices.first()).toHaveAttribute("aria-checked", "true");
    await capture(page, info, `shell-priority-order-${theme}`);
  });
}
