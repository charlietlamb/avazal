import type {
  CanvasDirectory,
  CanvasEntry,
} from "@avazal/schema/chat/surfaces";
import type { Document } from "@avazal/schema/documents/documents";
import type { TaskSource } from "@avazal/schema/tasks/tasks";
import { expect, type Locator, type Page, test } from "@playwright/test";
import type * as DeviceKey from "../../src/data/device-cache/device-key";
import type * as DeviceSeal from "../../src/data/device-cache/seal";
import type * as DeviceStore from "../../src/data/device-cache/store";
import type * as LazyPanes from "../../src/panes/lazy-panes";
import { callTool, mintKey } from "../agents";
import { CHAT_STATE, prepareChat } from "../chat";
import { expectInstant, loadingIn, openTimed } from "../instant";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { openTab } from "../support";

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: {
      readonly externalId: string;
      readonly id: string;
    };
  }[];
}

const PLAN_TEXT = "Six weeks to a paid pilot.";
const MEMO_TEXT = "Seats start at forty a month.";
const BRIEF_TEXT = "Agents read this from Slack.";
const TASK = "Draft the launch email";
const AGENT_TASK = "Book the launch venue";
const AGENT_NOTE = "Can someone book this?";
const AGENT_COMMENT = "Booked for Friday";
const CACHED_MS = 1500;
const SLOW_NETWORK_MS = 8000;
const PANEL_URL = /panel=canvas%3A|panel=canvas:/;
const CANVAS_COMMAND = /\/canvas/;
const CREATE_BUTTON = /^Create/;
const CREATE_LIST = /^Create list/;
const DEVICE_CACHE = {
  store: "/src/data/device-cache/store.ts",
  seal: "/src/data/device-cache/seal.ts",
  device: "/src/data/device-cache/device-key.ts",
  user: "avazal:device-user",
};
const LAZY_PANES = "/src/panes/lazy-panes.ts";
const ESCAPED = /[.*+?^${}()|[\]\\]/g;

let workspaceId = "";
let generalId = "";
let randomId = "";
let planId = "";
let memoId = "";
let listId = "";

const canvas = (title: string, text: string) =>
  slackControl<{ readonly id: string }>("/canvas", {
    title,
    html: `<h1>${title}</h1><p>${text}</p>`,
    markdown: text,
    user: SLACK.alice,
  }).then(({ id }) => id);

const commandMenu = (page: Page) =>
  page.getByRole("dialog", { name: "Command menu" });

const openMenu = async (page: Page) => {
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(commandMenu(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
  return commandMenu(page);
};

const option = (menu: Locator, label: string) =>
  menu.getByRole("option", {
    name: new RegExp(`^${label.replace(ESCAPED, "\\$&")}( |$)`),
  });

const editorText = (page: Page, text: string) =>
  page.getByRole("textbox", { name: "Document editor" }).getByText(text);

const tab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Conversation tabs" })
    .getByRole("link", { name, exact: true });

const timedTab = (page: Page, name: string, body: string, text: string) =>
  openTimed(page, {
    click: "nav[aria-label='Conversation tabs'] a",
    clickText: name,
    loading: loadingIn("main"),
    shown: `main ${body}`,
    shownText: text,
  });

const panesPreloaded = (page: Page) =>
  page.evaluate(async (path) => {
    const panes: typeof LazyPanes = await import(path);
    await Promise.all(
      [
        panes.ConversationPanelView,
        panes.CanvasCommentsSplit,
        panes.TaskItemPane,
        panes.ObjectPane,
      ].map((pane) => pane.preload())
    );
  }, LAZY_PANES);

const expectTabsInstant = async (page: Page) => {
  await panesPreloaded(page);
  const plan = () =>
    timedTab(page, "Launch plan", "[data-document-layout=canvas]", PLAN_TEXT);
  const canvas = await plan();
  const list = await timedTab(
    page,
    "Launch tracker",
    "[data-design=todo-body]",
    TASK
  );
  await tab(page, "Messages").click();
  const again = await plan();
  expectInstant(
    new Map([
      ["canvas", canvas],
      ["list", list],
      ["canvas again", again],
    ])
  );
};

const channelUrl = (conversationId: string) =>
  `/chat?workspace=${workspaceId}&conversation=${conversationId}`;

/* The device cache saves on a debounce; read the sealed snapshot through the
   app's own modules so the reload starts from what is really on disk. */
const persisted = (page: Page, needles: readonly string[]) =>
  expect
    .poll(
      () =>
        page.evaluate(
          async ({ modules, wanted }) => {
            const [store, seal, device]: [
              typeof DeviceStore,
              typeof DeviceSeal,
              typeof DeviceKey,
            ] = await Promise.all([
              import(modules.store),
              import(modules.seal),
              import(modules.device),
            ]);
            const key = await device.deviceKey();
            const prefix = `cache:${localStorage.getItem(modules.user)}`;
            const manifest = await store.readEntry<{
              readonly hashes?: readonly string[];
            }>(prefix);
            if (key === null || manifest?.hashes === undefined) {
              return false;
            }
            const texts = await Promise.all(
              manifest.hashes.map(async (hash) => {
                const at = `${prefix}:${hash}`;
                const sealed =
                  await store.readEntry<Parameters<typeof seal.openText>[1]>(
                    at
                  );
                return sealed === undefined
                  ? ""
                  : seal.openText(key, sealed, at);
              })
            );
            const text = texts.join("\n");
            return wanted.every((needle) => text.includes(needle));
          },
          { modules: DEVICE_CACHE, wanted: needles }
        ),
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe(true);

const warmed = (page: Page) => {
  const seen: string[] = [];
  page.on("response", (response) => {
    if (response.ok()) {
      seen.push(new URL(response.url()).pathname);
    }
  });
  return () =>
    expect
      .poll(
        () =>
          [
            seen.some((path) => path.endsWith("/slack/connect")),
            seen.some((path) => path.endsWith(`/lists/${listId}`)),
          ].join(),
        { timeout: SYNC_TIMEOUT_MS }
      )
      .toBe("true,true");
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/join", {
    channel: SLACK.random,
    user: SLACK.alice,
    silent: true,
  });
  planId = await canvas("Launch plan", PLAN_TEXT);
  memoId = await canvas("Pricing memo", MEMO_TEXT);
  const list = await slackControl<{ readonly id: string }>("/list", {
    title: "Launch tracker",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
    ],
    items: [{ fields: { Col0: { text: TASK } } }],
  });
  listId = list.id;
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "canvas",
    fileId: planId,
    label: "",
  });
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: listId,
    label: "Launch tracker",
  });
  await slackControl("/share", {
    channel: SLACK.random,
    fileId: memoId,
    user: SLACK.bob,
  });
  await slackControl("/share", {
    channel: SLACK.general,
    fileId: planId,
    user: SLACK.bob,
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const mode = await page.evaluate(
    async (id) =>
      (
        await fetch(`/v1/chat/workspaces/${id}/import`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        })
      ).status,
    workspaceId
  );
  expect(mode).toBeLessThan(300);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    const idOf = (externalId: string) =>
      sidebar.rows.find((row) => row.conversation.externalId === externalId)
        ?.conversation.id ?? "";
    generalId = idOf(SLACK.general);
    randomId = idOf(SLACK.random);
    expect([generalId, randomId]).not.toContain("");
    const canvases = await page.request.get(
      `/v1/chat/workspaces/${workspaceId}/canvases`
    );
    const directory: CanvasDirectory = await canvases.json();
    expect(
      directory.canvases
        .filter(({ fileId }) => [planId, memoId, listId].includes(fileId))
        .map(({ documentId: _, ...canvas }) => canvas)
    ).toEqual([
      {
        kind: "canvas",
        fileId: planId,
        title: "Launch plan",
        conversationId: generalId,
      },
      {
        kind: "list",
        fileId: listId,
        title: "Launch tracker",
        conversationId: generalId,
      },
      {
        kind: "canvas",
        fileId: memoId,
        title: "Pricing memo",
        conversationId: randomId,
      },
    ]);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
    await slackControl("/leave", {
      channel: SLACK.random,
      user: SLACK.alice,
      silent: true,
    });
  }
});

test("canvas and list tabs open without a loading state once in the channel", async ({
  page,
}) => {
  const ready = warmed(page);
  await page.goto(channelUrl(generalId));
  await expect(tab(page, "Launch plan")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await ready();
  await expectTabsInstant(page);
});

test("the app tab for a canvas or list is titled with its name alone", async ({
  page,
}) => {
  await page.goto(channelUrl(generalId));
  for (const name of ["Launch plan", "Launch tracker"]) {
    await tab(page, name).click({ timeout: SYNC_TIMEOUT_MS });
    await expect(
      page.locator("[data-design=chat-tab]:has([aria-current=page])")
    ).toHaveAttribute("title", name);
  }
});

test("canvas and list tabs in a channel not yet visited open without a loading state", async ({
  page,
}) => {
  const ready = warmed(page);
  await page.goto(channelUrl(randomId));
  await ready();
  await page
    .locator(`[data-design=chat-sidebar] a[href*="${generalId}"]`)
    .first()
    .click();
  await expect(tab(page, "Launch plan")).toBeVisible({ timeout: CACHED_MS });
  await expectTabsInstant(page);
});

test("after a reload tabs, canvases and lists paint from the device cache while Slack is slow", async ({
  page,
}) => {
  const ready = warmed(page);
  await page.goto(channelUrl(generalId));
  await ready();
  await persisted(page, ["tab-titles", "canvas-document", listId]);
  await page.route(
    new RegExp(
      `/v1/(chat/conversations/[^/]+/(tab-titles|lists/${listId})|documents/slack/connect)`
    ),
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, SLOW_NETWORK_MS));
      await route.continue().catch(() => undefined);
    }
  );
  await page.reload();
  await expect(tab(page, "Messages")).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await expect(tab(page, "Launch plan")).toBeVisible({ timeout: CACHED_MS });
  await expectTabsInstant(page);
});

test("⌘K finds every canvas from mail once, including ones only shared in messages and connected as documents", async ({
  page,
}) => {
  const connected = await page.request.post("/v1/documents/slack/connect", {
    data: { conversationId: randomId, fileId: memoId },
  });
  expect(connected.ok()).toBe(true);
  await openTab(page, "updates");
  const menu = await openMenu(page);
  await menu.getByRole("combobox").fill("Pricing memo");
  const memo = option(menu, "Pricing memo");
  await expect(memo).toHaveCount(1, { timeout: SYNC_TIMEOUT_MS });
  await expect(memo).toContainText("Canvas in random");
  await memo.click();
  await expect(page).toHaveURL(PANEL_URL);
  await expect(page).toHaveURL(new RegExp(`conversation=${randomId}`));
  await expect(editorText(page, MEMO_TEXT)).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("⌘K lists a canvas once even when it is both a tab and shared", async ({
  page,
}) => {
  await page.goto(channelUrl(randomId));
  const menu = await openMenu(page);
  await menu.getByRole("combobox").fill("canvas launch");
  await expect(option(menu, "Launch plan")).toHaveCount(1, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(option(menu, "Launch plan")).toContainText("Canvas in general");
  await option(menu, "Launch plan").click();
  await expect(page).toHaveURL(new RegExp(`conversation=${generalId}`));
  await expect(editorText(page, PLAN_TEXT)).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("⌘K finds a Slack list tab by name", async ({ page }) => {
  await page.goto(channelUrl(randomId));
  const menu = await openMenu(page);
  await menu.getByRole("combobox").fill("launch tracker");
  await expect(option(menu, "Launch tracker")).toHaveCount(1, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(option(menu, "Launch tracker")).toContainText("List in general");
  await option(menu, "Launch tracker").click();
  await expect(page).toHaveURL(new RegExp(`conversation=${generalId}`));
  await expect(page.getByText(TASK)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
});

test("canvas mentions in a message open the canvas, and ones the viewer can't access show as private", async ({
  page,
}, info) => {
  const text = `Canvas mentions ${Date.now()}`;
  await slackControl("/post", {
    channel: SLACK.random,
    user: SLACK.bob,
    text,
    blocks: [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [
              { type: "text", text: `${text}: ` },
              { type: "canvas", file_id: memoId },
              { type: "text", text: " and " },
              { type: "canvas", file_id: "F0PRIVATE01" },
            ],
          },
        ],
      },
    ],
  });
  await page.goto(channelUrl(randomId));
  const posted = page.locator("[data-message]", { hasText: text });
  const shared = posted.getByRole("link", {
    name: "Pricing memo",
    exact: true,
  });
  const hidden = posted.locator('[data-object="unavailable"]');
  await expect(shared).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await expect(hidden).toHaveText("Private canvas");
  await expect(hidden.locator("a")).toHaveCount(0);
  await posted.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("canvas-mentions.png") });
  const before = page.url();
  await hidden.click();
  expect(page.url()).toBe(before);
  await shared.click();
  await expect(editorText(page, MEMO_TEXT)).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("pasted canvas and list urls open in Avazal, and private canvases show as private", async ({
  page,
}, info) => {
  const text = `Pasted ${Date.now()}`;
  const privateUrl = "https://acme.slack.com/docs/T0ACME/F0PRIVATE01";
  const listUrl = `https://acme.slack.com/lists/T0ACME/${listId}`;
  await slackControl("/post", {
    channel: SLACK.random,
    user: SLACK.bob,
    text,
    blocks: [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [
              { type: "text", text: `${text} ` },
              {
                type: "link",
                url: `https://acme.slack.com/docs/T0ACME/${memoId}`,
              },
              { type: "text", text: " " },
              { type: "link", url: privateUrl },
              { type: "text", text: " " },
              {
                type: "list_record",
                file_id: listId,
                text: listUrl,
                url: listUrl,
              },
              { type: "text", text: ` synced before: ${privateUrl} ` },
              { type: "user", user_id: SLACK.alice },
              { type: "text", text: ` ${listUrl}` },
            ],
          },
        ],
      },
    ],
  });
  await page.goto(channelUrl(randomId));
  const posted = page.locator("[data-message]", { hasText: text });
  const shared = posted.getByRole("link", {
    name: "Pricing memo",
    exact: true,
  });
  const hidden = posted.locator('[data-object="unavailable"]');
  await expect(shared).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await expect(hidden).toHaveText(["Private canvas", "Private canvas"]);
  await expect(hidden.locator("a")).toHaveCount(0);
  await expect(posted.locator('[data-object="external"]')).toHaveCount(0);
  await expect(
    posted.locator("[data-object]", { hasText: "Launch tracker" })
  ).toHaveCount(2);
  await expect(posted).not.toContainText("acme.slack.com");
  await posted.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("pasted-links.png") });
  const before = page.url();
  await hidden.first().click();
  expect(page.url()).toBe(before);
  await shared.click();
  await expect(editorText(page, MEMO_TEXT)).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("/canvas creates a canvas, opens it as a tab and posts it in the channel", async ({
  page,
}) => {
  await page.goto(channelUrl(generalId));
  const composer = page.getByRole("textbox", { name: "Message #general" });
  await composer.click();
  await composer.pressSequentially("/canv");
  await expect(
    page.getByRole("option", { name: CANVAS_COMMAND })
  ).toBeVisible();
  await page.keyboard.press("Enter");
  await composer.pressSequentially("Launch retro");
  const create = page.getByRole("listbox", { name: "Create" });
  await expect(create).toContainText("Canvas “Launch retro”");
  await expect(page.getByRole("button", { name: CREATE_BUTTON })).toBeEnabled();
  await page.keyboard.press("Enter");
  await expect(tab(page, "Launch retro")).toHaveAttribute(
    "aria-current",
    "page",
    { timeout: SYNC_TIMEOUT_MS }
  );
  await expect(page).toHaveURL(PANEL_URL);
  await tab(page, "Messages").click();
  await expect(page.locator("[data-message]").last()).toContainText(
    "Launch retro",
    { timeout: SYNC_TIMEOUT_MS }
  );
  await page.reload();
  await expect(tab(page, "Launch retro")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("/list picks fields from every Slack type, then opens the list as a tab", async ({
  page,
}) => {
  await page.goto(channelUrl(generalId));
  const composer = page.getByRole("textbox", { name: "Message #general" });
  await composer.click();
  await composer.pressSequentially("/list Launch board");
  const create = page.getByRole("listbox", { name: "Create" });
  await expect(create).toContainText("List “Launch board”");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "New list" });
  await expect(
    dialog.getByRole("textbox", { name: "Name", exact: true })
  ).toHaveValue("Launch board");
  await dialog.getByRole("button", { name: "Add field" }).click();
  const types = page.getByRole("menu");
  await expect(types.getByRole("menuitem")).toHaveCount(23);
  await types.getByRole("textbox", { name: "Search field types" }).fill("ema");
  await types.getByRole("menuitem", { name: "Email" }).click();
  await dialog.getByRole("button", { name: "Remove Due date" }).click();
  await expect(dialog).toContainText("4 fields, including Name");
  await dialog.getByRole("button", { name: CREATE_LIST }).click();
  await expect(dialog).toBeHidden({ timeout: SYNC_TIMEOUT_MS });
  await expect(tab(page, "Launch board")).toHaveAttribute(
    "aria-current",
    "page",
    { timeout: SYNC_TIMEOUT_MS }
  );
  for (const name of ["Status", "Assignee", "Email"]) {
    await expect(page.getByRole("columnheader", { name })).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
  }
  await expect(
    page.getByRole("columnheader", { name: "Due date" })
  ).toHaveCount(0);
});

test("an agent reads a channel's canvases and lists, and pasted Slack links, over MCP", async ({
  page,
}) => {
  const brief = await canvas("Agent brief", BRIEF_TEXT);
  await slackControl("/share", {
    channel: SLACK.general,
    fileId: brief,
    user: SLACK.bob,
  });
  await page.goto("/");
  const secret = await mintKey(page, [
    "chat:read",
    "documents:read",
    "search:read",
  ]);
  const inGeneral = { workspaceId, conversationId: generalId };
  const briefEntry = async () =>
    (
      await callTool<{ items: CanvasEntry[] }>(
        page,
        secret,
        "canvases_list",
        inGeneral
      )
    ).items.find(({ fileId }) => fileId === brief);
  await expect
    .poll(async () => (await briefEntry())?.documentId, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBeNull();

  const read = await callTool<Document>(page, secret, "canvases_get", {
    conversationId: generalId,
    fileId: brief,
  });
  expect(read.markdown).toContain(BRIEF_TEXT);
  expect((await briefEntry())?.documentId).toBe(read.node.id);

  const lists = await callTool<{ items: CanvasEntry[] }>(
    page,
    secret,
    "lists_list",
    inGeneral
  );
  expect(lists.items.map(({ fileId }) => fileId)).toContain(listId);
  const tracker = await callTool<TaskSource>(page, secret, "lists_get", {
    conversationId: generalId,
    fileId: listId,
  });
  const task = tracker.tasks.find((item) =>
    JSON.stringify(item.values).includes(TASK)
  );
  expect(task).toBeDefined();
  const item = await callTool<{
    item: { id: string };
    list: { title: string };
  }>(page, secret, "lists_item", {
    conversationId: generalId,
    fileId: listId,
    itemId: task?.id,
  });
  expect(item).toMatchObject({
    item: { id: task?.id },
    list: { title: "Launch tracker" },
  });

  const listUrl = `https://acme.slack.com/lists/T0ACME/${listId}`;
  const briefUrl = `https://acme.slack.com/docs/T0ACME/${brief}`;
  const resolved = await callTool<{ links: unknown[] }>(
    page,
    secret,
    "refs_resolve",
    { urls: [listUrl, briefUrl] }
  );
  expect(resolved.links).toEqual([
    {
      url: listUrl,
      object: expect.objectContaining({ _tag: "List", fileId: listId }),
    },
    {
      url: briefUrl,
      object: expect.objectContaining({ title: "Agent brief" }),
    },
  ]);
});

test("an agent marks a todo done, comments on it, and reacts and unreacts over MCP", async ({
  page,
}) => {
  const todos = await slackControl<{ readonly id: string }>("/list", {
    title: "Agent todos",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
      { id: "Col2", name: "Assignee", type: "todo_assignee" },
    ],
    items: [
      {
        fields: { Col0: { text: AGENT_TASK } },
        comments: [{ user: SLACK.bob, text: AGENT_NOTE }],
      },
    ],
  });
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: todos.id,
    label: "Agent todos",
  });
  await page.goto("/");
  const secret = await mintKey(page, ["chat:read", "chat:write"]);
  const inList = { conversationId: generalId, fileId: todos.id };
  const source = await callTool<TaskSource>(page, secret, "lists_get", inList);
  const itemId = source.tasks.find((item) =>
    JSON.stringify(item.values).includes(AGENT_TASK)
  )?.id;
  expect(itemId).toBeDefined();
  const item = { ...inList, itemId };

  await callTool(page, secret, "todos_complete", item);
  const doneField = source.fields.find(({ role }) => role === "done")?.id ?? "";
  await expect
    .poll(
      async () =>
        (
          await callTool<{
            item: { values: Record<string, unknown> };
          }>(page, secret, "lists_item", item)
        ).item.values[doneField],
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toEqual({ _tag: "Checkbox", checked: true });

  await callTool(page, secret, "lists_item_comment", {
    ...item,
    text: AGENT_COMMENT,
  });
  await expect
    .poll(
      async () =>
        (
          await callTool<{ items: { markdown: string }[] }>(
            page,
            secret,
            "lists_item_comments",
            item
          )
        ).items.map(({ markdown }) => markdown),
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toEqual([AGENT_NOTE, AGENT_COMMENT]);

  const sent = await callTool<{ id: string }>(page, secret, "messages_send", {
    conversationId: generalId,
    text: "Agent reacts to this",
  });
  const message = { conversationId: generalId, messageId: sent.id };
  const reactions = async () =>
    (
      await callTool<{ message: { reactions: { emoji: string }[] } }>(
        page,
        secret,
        "messages_get",
        message
      )
    ).message.reactions.map(({ emoji }) => emoji);
  await callTool(page, secret, "messages_react", { ...message, emoji: "eyes" });
  await expect.poll(reactions, { timeout: SYNC_TIMEOUT_MS }).toContain("eyes");
  await callTool(page, secret, "messages_unreact", {
    ...message,
    emoji: "eyes",
  });
  await expect
    .poll(reactions, { timeout: SYNC_TIMEOUT_MS })
    .not.toContain("eyes");
});
