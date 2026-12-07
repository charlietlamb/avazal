import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { stackQuery } from "../support";
import { clearTriggers, pickWhen } from "../trigger-seed";

interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

interface TriggerRun extends Record<string, unknown> {
  readonly deliveries: unknown;
  readonly id: string;
  readonly match: {
    readonly items?: readonly { readonly id: string; readonly move: string }[];
  } | null;
  readonly state: string;
}

type ListCells = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const NAME = "Todo status";
const LIST_TITLE = "Todos";
const OPEN_TITLE = "Ship the onboarding checklist";
const OTHER_TITLE = "Fix the login redirect";
const DONE_TITLE = "Write the parity report";
const RELATED =
  "Shipping the onboarding checklist is in progress as of this morning";
const UNRELATED = "Lunch is at noon in the big room";
const NEGATED = "Shipping the onboarding checklist is NOT done yet";
const REOPEN = "Write the parity report again, it's stale";
const CLOSED = "The parity report write up is in the drive";
const PROMPT =
  "Did this message change where the todo stands? Update its status to reflect this.";
const ROUTE = `Updates the item in ${LIST_TITLE}`;
const LABELLER_TRIGGER_CACHE_MS = 31_000;
const CHANGE = `${OPEN_TITLE}: To do → In progress`;
const STATUS = {
  id: "Col1",
  name: "Status",
  type: "select",
  options: {
    choices: [
      { value: "OptTodo", label: "To do" },
      { value: "OptDoing", label: "In progress" },
      { value: "OptBlocked", label: "Blocked" },
      { value: "OptDone", label: "Done" },
    ],
  },
};
const OPEN_MENU = '[role="menu"]:not([data-closed])';

let workspaceId = "";
let generalId = "";
let list: SeededList = { id: "", itemIds: [] };
let triggerId = "";

const editor = (page: Page) => page.locator('[data-design="trigger-editor"]');

const settle = (page: Page) =>
  page
    .locator(OPEN_MENU)
    .last()
    .evaluate((element) =>
      Promise.allSettled(
        element.getAnimations().map(({ finished }) => finished)
      )
    );

const triggerRuns = () =>
  stackQuery<TriggerRun>(
    "SELECT id, state, match, deliveries FROM agent_runs WHERE trigger_id = $1 ORDER BY created_at",
    [triggerId]
  );

const statusCell = async (itemId: string) => {
  const cells = await slackControl<ListCells | null>(
    `/list-item?list=${list.id}&item=${itemId}`
  );
  return cells?.Col1?.select;
};

const post = (text: string) =>
  slackControl("/post", { channel: SLACK.general, text, user: SLACK.bob });

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 240_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  list = await slackControl<SeededList>("/list", {
    title: LIST_TITLE,
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      STATUS,
    ],
    items: [
      { fields: { Col0: { text: OPEN_TITLE }, Col1: { select: ["OptTodo"] } } },
      {
        fields: { Col0: { text: OTHER_TITLE }, Col1: { select: ["OptTodo"] } },
      },
      { fields: { Col0: { text: DONE_TITLE }, Col1: { select: ["OptDone"] } } },
    ],
  });
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: list.id,
    label: LIST_TITLE,
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.status()).toBeLessThan(300);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    generalId =
      sidebar.rows.find(
        ({ conversation }) => conversation.externalId === SLACK.general
      )?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await slackControl("/share", {
    channel: SLACK.general,
    fileId: list.id,
    user: SLACK.bob,
  });
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${list.id}`
  );
  await expect(page.getByText(OPEN_TITLE)).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect
    .poll(
      async () =>
        (
          await stackQuery<{ count: string }>(
            "SELECT count(*) FROM chat_task_rows WHERE file_id = $1 AND done = false",
            [list.id]
          )
        )[0]?.count,
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe("2");
  await clearTriggers(page);
  await ensureFakeKey(page);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`the editor builds an open item condition and an update route · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/w/settings/triggers/new");
    const form = editor(page);
    await form.getByLabel("Name").fill(`${NAME} ${theme}`);
    await form.getByLabel("Prompt").fill(PROMPT);
    await pickWhen(page, ["Slack", "Messages", "Any message"], form);
    await form.getByText("+ route").click();
    await page
      .locator(OPEN_MENU)
      .getByRole("menuitem", { name: "Update the matched item…" })
      .click();
    await settle(page);
    await page.screenshot({
      path: info.outputPath(`route-menu-${theme}.png`),
    });
    await page
      .getByRole("menuitem", { name: `Status in ${LIST_TITLE}` })
      .click();
    await page.keyboard.press("Escape");
    await expect(
      form.getByRole("button", { name: `Remove ${ROUTE}` })
    ).toBeVisible();
    await expect(form.getByText("about an open item in")).toBeVisible();
    await expect(
      form.getByRole("button", { name: LIST_TITLE, exact: true })
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`editor-${theme}.png`) });
  });
}

test("a related message updates only its todo, and history undoes it", async ({
  page,
}, info) => {
  await page.goto("/w/settings/triggers/new");
  await ensureFakeKey(page);
  await page.reload();
  const form = editor(page);
  await form.getByLabel("Name").fill(NAME);
  await form.getByLabel("Prompt").fill(PROMPT);
  await form.getByRole("button", { name: "Agent" }).click();
  await page.getByRole("menuitem", { name: "Scripted" }).first().click();
  await pickWhen(page, ["Slack", "Messages", "Any message"], form);
  await form.getByText("+ route").click();
  await page
    .locator(OPEN_MENU)
    .getByRole("menuitem", { name: "Update the matched item…" })
    .click();
  await settle(page);
  await page.getByRole("menuitem", { name: `Status in ${LIST_TITLE}` }).click();
  await page.keyboard.press("Escape");
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/v1/triggers"
  );
  await form.getByRole("button", { name: "Save" }).click();
  const created = await saved;
  expect(created.status()).toBe(201);
  triggerId = ((await created.json()) as { readonly id: string }).id;
  await page.waitForTimeout(LABELLER_TRIGGER_CACHE_MS);

  await post(UNRELATED);
  await post(CLOSED);
  await post(NEGATED);
  await post(RELATED);
  await expect
    .poll(async () => (await triggerRuns()).length, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe(1);
  const [run] = await triggerRuns();
  const taskId = `${generalId}/${list.id}/${list.itemIds[0]}`;
  expect(run?.match?.items).toMatchObject([{ id: taskId, move: "doing" }]);
  await expect
    .poll(async () => (await triggerRuns())[0]?.state, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe("needs_input");

  const key = await page.request.post("/v1/agents/keys", {
    data: {
      name: `Todo status ${Date.now()}`,
      scopes: ["tasks:read", "tasks:write"],
    },
  });
  expect(key.status(), await key.text()).toBeLessThan(300);
  const { secret } = (await key.json()) as { readonly secret: string };
  const asRun = (data: Record<string, unknown>) =>
    page.request.post("/workspace/v1/tasks.update", {
      headers: { "x-api-key": secret, [RUN_HEADER]: run?.id ?? "" },
      data,
    });
  const other = await asRun({
    id: `${generalId}/${list.id}/${list.itemIds[1]}`,
    status: "In progress",
  });
  expect(other.status()).toBe(403);
  expect(await statusCell(list.itemIds[1] ?? "")).toEqual(["OptTodo"]);
  const invalid = await asRun({ id: taskId, status: "Shipping" });
  expect(invalid.status()).toBeGreaterThanOrEqual(400);
  const renamed = await asRun({ id: taskId, title: "Renamed" });
  expect(renamed.status()).toBe(403);
  const contrary = await asRun({ id: taskId, status: "Done" });
  expect(contrary.status()).toBe(403);
  expect(await statusCell(list.itemIds[0] ?? "")).toEqual(["OptTodo"]);
  const updated = await asRun({ id: taskId, status: "In progress" });
  expect(updated.status(), await updated.text()).toBe(200);
  expect(await statusCell(list.itemIds[0] ?? "")).toEqual(["OptDoing"]);

  const answered = await page.request.post(
    `/v1/agents/runs/${run?.id}/answers`,
    { data: { questionId: "q0", answer: "No" } }
  );
  expect(answered.status()).toBeLessThan(300);
  await expect
    .poll(async () => JSON.stringify((await triggerRuns())[0]?.deliveries), {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toContain(CHANGE);

  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(`/w/settings/triggers?view=runs&run=${run?.id}`);
    const changes = page.locator('[data-design="run-changes"]');
    await expect(changes).toContainText(CHANGE);
    await page.screenshot({ path: info.outputPath(`history-${theme}.png`) });
  }
  const changes = page.locator('[data-design="run-changes"]');
  await changes.getByRole("button", { name: "Undo" }).click();
  await expect(changes.getByText("Undone")).toBeVisible();
  await expect
    .poll(() => statusCell(list.itemIds[0] ?? ""))
    .toEqual(["OptTodo"]);
  await page.reload();
  await expect(changes.getByText("Undone")).toBeVisible();
  await page.screenshot({ path: info.outputPath("history-undone-dark.png") });
});

test("a message that a done todo needs redoing reopens it, and only that way", async ({
  page,
}) => {
  await post(REOPEN);
  await expect
    .poll(async () => (await triggerRuns()).length, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe(2);
  const run = (await triggerRuns())[1];
  const taskId = `${generalId}/${list.id}/${list.itemIds[2]}`;
  expect(run?.match?.items).toMatchObject([{ id: taskId, move: "reopen" }]);
  await expect
    .poll(async () => (await triggerRuns())[1]?.state, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe("needs_input");

  const key = await page.request.post("/v1/agents/keys", {
    data: {
      name: `Todo reopen ${Date.now()}`,
      scopes: ["tasks:read", "tasks:write"],
    },
  });
  const { secret } = (await key.json()) as { readonly secret: string };
  const asRun = (status: string) =>
    page.request.post("/workspace/v1/tasks.update", {
      headers: { "x-api-key": secret, [RUN_HEADER]: run?.id ?? "" },
      data: { id: taskId, status },
    });
  const reopened = await asRun("To do");
  expect(reopened.status(), await reopened.text()).toBe(200);
  expect(await statusCell(list.itemIds[2] ?? "")).toEqual(["OptTodo"]);
  expect((await asRun("Done")).status()).toBe(403);
  expect(await statusCell(list.itemIds[2] ?? "")).toEqual(["OptTodo"]);
});
