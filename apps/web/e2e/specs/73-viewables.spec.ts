import { expect, type Page, test } from "@playwright/test";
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

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: {
      readonly externalId: string;
      readonly id: string;
    };
  }[];
}

interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}

const CHANNEL = "C0LAUNCH";
const PANEL_CANVAS = /panel=canvas/;
const CANVAS = "Pricing launch copy";
const CANVAS_TEXT = "Volume tiers go live with the new page on Tuesday.";
const TODO = "Ship volume tiers to prod";
const STANDALONE_TODO = "Delete standalone launch follow-up";
const MESSAGE = "Launch copy is in the canvas, and the follow-up is a to-do.";

let canvasId = "";
let listId = "";
let itemId = "";
let standaloneItemId = "";
let workspaceId = "";
let channelId = "";

const canvasPath = () => `/${workspaceId}/v/canvas_${canvasId}`;
const todoPath = (id = itemId) => `/${workspaceId}/v/todo_${listId}_${id}`;

const posted = (page: Page) =>
  page.locator("[data-message]", { hasText: MESSAGE });

const card = (page: Page, kind: "canvas" | "todo") =>
  posted(page).locator(`[data-viewable-card=${kind}]`);

const frame = (page: Page, kind: "canvas" | "todo") =>
  page.locator(`[data-viewable=${kind}]`);

const paneOf = (page: Page, kind: "canvas" | "todo") =>
  page.locator("[data-pane-card]", { has: frame(page, kind) });

const openChannel = async (page: Page) => {
  await page.goto(`/chat?workspace=${workspaceId}&conversation=${channelId}`);
  await expect(card(page, "canvas")).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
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
  await slackControl("/conversation", {
    id: CHANNEL,
    kind: "public_channel",
    name: "launch",
    members: [SLACK.alice, SLACK.bob],
  });
  const canvas = await slackControl<{ readonly id: string }>("/canvas", {
    title: CANVAS,
    html: `<h1>${CANVAS}</h1><p>${CANVAS_TEXT}</p>`,
    markdown: CANVAS_TEXT,
    user: SLACK.alice,
  });
  canvasId = canvas.id;
  await slackControl("/tab", {
    channel: CHANNEL,
    type: "canvas",
    fileId: canvasId,
    label: CANVAS,
  });
  const list = await slackControl<SeededList>("/list", {
    title: "Launch",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
    ],
    items: [
      { fields: { Col0: { text: TODO }, Col1: { checkbox: false } } },
      {
        fields: {
          Col0: { text: STANDALONE_TODO },
          Col1: { checkbox: false },
        },
      },
    ],
  });
  listId = list.id;
  itemId = list.itemIds[0] ?? "";
  standaloneItemId = list.itemIds[1] ?? "";
  await slackControl("/tab", {
    channel: CHANNEL,
    type: "list",
    fileId: listId,
    label: "Launch",
  });
  const listUrl = `https://acme.slack.com/lists/T0ACME/${listId}?record_id=${itemId}`;
  await slackControl("/post", {
    channel: CHANNEL,
    user: SLACK.bob,
    text: MESSAGE,
    blocks: [
      {
        type: "rich_text",
        elements: [
          {
            type: "rich_text_section",
            elements: [
              { type: "text", text: `${MESSAGE} ` },
              {
                type: "link",
                url: `https://acme.slack.com/docs/T0ACME/${canvasId}`,
              },
              { type: "text", text: " " },
              { type: "link", url: listUrl },
            ],
          },
        ],
      },
    ],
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
    channelId =
      sidebar.rows.find((row) => row.conversation.externalId === CHANNEL)
        ?.conversation.id ?? "";
    expect(channelId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const touched = await page.request.patch(
    `/v1/chat/conversations/${channelId}/lists/${listId}/items/${itemId}`,
    { data: { fieldId: "Col1", value: { _tag: "Checkbox", checked: false } } }
  );
  expect(touched.ok()).toBe(true);
  await expect(async () => {
    const response = await page.request.post("/v1/refs/resolve", {
      data: { urls: [todoPath()] },
    });
    expect(JSON.stringify(await response.json())).toContain(TODO);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

for (const theme of ["dark", "light"] as const) {
  test(`a canvas link unfurls as a card that opens the canvas in the side panel · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openChannel(page);
    await expect(card(page, "canvas")).toContainText(CANVAS);
    await expect(card(page, "todo")).toContainText(TODO);
    await posted(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`chat-card-${theme}.png`) });
    await card(page, "canvas").click();
    const pane = paneOf(page, "canvas");
    await expect(pane).toHaveCount(1);
    await expect(page.locator("[data-pane-card]")).toHaveCount(2);
    await expect(
      pane.getByRole("heading", { name: CANVAS, exact: true })
    ).toBeVisible();
    await expect(pane.getByText(CANVAS_TEXT).first()).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(pane.locator("[data-viewable-access=workspace]")).toHaveText(
      "Workspace"
    );
    await expect(pane.getByRole("button", { name: "Copy link" })).toBeVisible();
    await expect(
      pane.getByRole("link", { name: "Open in new tab" })
    ).toHaveAttribute("href", new RegExp(`${canvasPath()}$`));
    await page.screenshot({
      path: info.outputPath(`panel-canvas-${theme}.png`),
    });
  });
}

for (const theme of ["dark", "light"] as const) {
  test(`a to-do card opens the to-do in the same side panel frame · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openChannel(page);
    await card(page, "todo").click();
    const pane = paneOf(page, "todo");
    await expect(pane).toHaveCount(1);
    await expect(
      pane.getByRole("heading", { name: TODO, exact: true })
    ).toBeVisible();
    const body = pane.locator("[data-design=todo-pane]");
    await expect(body.getByText(TODO).first()).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(pane.locator("[data-design=todo-pane-header]")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`panel-todo-${theme}.png`) });
    await card(page, "canvas").click();
    await expect(paneOf(page, "canvas")).toHaveCount(1);
    await expect(paneOf(page, "todo")).toHaveCount(0);
    await expect(page.locator("[data-pane-card]")).toHaveCount(2);
  });
}

test("⌘-click on a card opens the web link in a new tab", async ({
  context,
  page,
}) => {
  await openChannel(page);
  const [opened] = await Promise.all([
    context.waitForEvent("page"),
    card(page, "canvas").click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(opened).toHaveURL(new RegExp(`${canvasPath()}$`));
  await expect(page.locator("[data-pane-card]")).toHaveCount(1);
});

for (const theme of ["dark", "light"] as const) {
  test(`the web link renders the same frame full width for a member · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(canvasPath());
    const canvas = frame(page, "canvas");
    await expect(
      canvas.getByRole("heading", { name: CANVAS, exact: true })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(canvas.getByText(CANVAS_TEXT).first()).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(
      canvas.getByRole("link", { name: "Open in Avazal" })
    ).toHaveAttribute("href", PANEL_CANVAS);
    await page.screenshot({ path: info.outputPath(`web-canvas-${theme}.png`) });
    await page.goto(todoPath());
    await expect(
      frame(page, "todo").getByRole("heading", { name: TODO, exact: true })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(
      frame(page, "todo")
        .locator("[data-design=todo-pane]")
        .getByText(TODO)
        .first()
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await page.screenshot({ path: info.outputPath(`web-todo-${theme}.png`) });
  });
}

test("the web link shows nothing of the object to a signed-out visitor", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto(canvasPath());
  await expect(page.locator("body")).toBeVisible();
  await expect(page.getByText(CANVAS_TEXT)).toHaveCount(0);
  await expect(frame(page, "canvas")).toHaveCount(0);
  const resolved = await page.request.post("/v1/refs/resolve", {
    data: { urls: [canvasPath()] },
  });
  expect(resolved.ok()).toBe(false);
  await context.close();
});

test("the web link is denied to someone outside the workspace", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `outsider.${Date.now()}@elsewhere.example`,
      password: "correct-horse-battery-staple",
      name: "Outside Olive",
    },
  });
  expect(signedUp.status()).toBe(200);
  const resolved = await page.request.post("/v1/refs/resolve", {
    data: { urls: [canvasPath(), todoPath()] },
  });
  expect(resolved.ok()).toBe(true);
  expect(Object.keys(await resolved.json())).toEqual([]);
  await page.goto(canvasPath());
  await expect(page.getByText(CANVAS_TEXT)).toHaveCount(0);
  await expect(frame(page, "canvas")).toHaveCount(0);
  for (const id of [`canvas_${canvasId}`, `todo_${listId}_${itemId}`]) {
    const share = await page.request.put(`/v1/viewables/${id}/share`);
    expect(share.status()).toBe(404);
  }
  await context.close();
});

for (const theme of ["dark", "light"] as const) {
  test(`a canvas and a to-do publish read-only links that work signed out until turned off · ${theme}`, async ({
    browser,
    page,
  }, info) => {
    await page.goto(canvasPath());
    const links = new Map<"canvas" | "todo", string>();
    for (const [kind, id] of [
      ["canvas", `canvas_${canvasId}`],
      ["todo", `todo_${listId}_${itemId}`],
    ] as const) {
      const share = await page.request.put(`/v1/viewables/${id}/share`);
      expect(share.status()).toBe(200);
      const { token } = (await share.json()) as { readonly token: string };
      links.set(kind, `/share/${token}`);
    }
    const context = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });
    const visitor = await context.newPage();
    await visitor.emulateMedia({ colorScheme: theme });
    await visitor.goto(links.get("canvas") ?? "");
    const canvas = visitor.locator("[data-shared-viewable=canvas]");
    await expect(canvas.getByText(CANVAS_TEXT)).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(visitor.getByText("launch", { exact: true })).toHaveCount(0);
    await expect(visitor.getByText("edited")).toHaveCount(0);
    await visitor.screenshot({
      path: info.outputPath(`public-canvas-${theme}.png`),
    });
    await visitor.goto(links.get("todo") ?? "");
    const todo = visitor.locator("[data-shared-viewable=todo]");
    await expect(
      todo.locator("header").getByRole("heading", { name: TODO })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(todo.locator("[data-shared-status=open]")).toBeVisible();
    await expect(visitor.getByRole("textbox")).toHaveCount(0);
    await expect(visitor.getByText("Comment")).toHaveCount(0);
    await visitor.screenshot({
      path: info.outputPath(`public-todo-${theme}.png`),
    });
    for (const id of [`canvas_${canvasId}`, `todo_${listId}_${itemId}`]) {
      const off = await page.request.delete(`/v1/viewables/${id}/share`);
      expect(off.status()).toBe(204);
    }
    for (const link of links.values()) {
      await visitor.goto(link);
      await expect(
        visitor.getByText("This link isn’t available")
      ).toBeVisible();
    }
    await context.close();
  });
}

test("deleting a pinned to-do closes its viewable pane", async ({
  page,
}, info) => {
  await openChannel(page);
  await card(page, "todo").click();
  const pane = paneOf(page, "todo");
  const details = pane.getByRole("complementary", { name: "Item details" });
  await expect(details.locator("[data-design=todo-pane-title]")).toHaveText(
    TODO,
    { timeout: SYNC_TIMEOUT_MS }
  );
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.screenshot({
      path: info.outputPath(`pinned-todo-${theme}.png`),
    });
  }
  await details.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Delete issue…" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Delete issue?",
    exact: true,
  });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("delete-pinned-todo.png") });
  const deleted = page.waitForResponse(
    (response) =>
      response.request().method() === "DELETE" &&
      new URL(response.url()).pathname ===
        `/v1/chat/conversations/${channelId}/lists/${listId}/items/${itemId}`
  );
  await dialog
    .getByRole("button", { name: "Delete issue", exact: true })
    .click();
  expect((await deleted).ok()).toBe(true);
  await expect(dialog).toHaveCount(0);
  await expect(pane).toHaveCount(0);
  await expect(page.locator("[data-pane-card]")).toHaveCount(1);
  await expect(
    page.getByText("You don’t have access to this todo")
  ).toHaveCount(0);
  await expect(posted(page)).toBeVisible();
  await page.screenshot({ path: info.outputPath("deleted-pinned-todo.png") });
});

test("deleting a standalone to-do returns to its list", async ({
  page,
}, info) => {
  await page.goto(todoPath(standaloneItemId));
  const details = frame(page, "todo").getByRole("complementary", {
    name: "Item details",
  });
  await expect(details.locator("[data-design=todo-pane-title]")).toHaveText(
    STANDALONE_TODO,
    { timeout: SYNC_TIMEOUT_MS }
  );
  await details.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Delete issue…" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Delete issue?",
    exact: true,
  });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.screenshot({
    path: info.outputPath("delete-standalone-todo.png"),
  });
  const deleted = page.waitForResponse(
    (response) =>
      response.request().method() === "DELETE" &&
      new URL(response.url()).pathname ===
        `/v1/chat/conversations/${channelId}/lists/${listId}/items/${standaloneItemId}`
  );
  await dialog
    .getByRole("button", { name: "Delete issue", exact: true })
    .click();
  expect((await deleted).status()).toBe(204);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/chat" &&
      url.searchParams.get("workspace") === workspaceId &&
      url.searchParams.get("conversation") === channelId &&
      url.searchParams.get("panel") === `list:${listId}` &&
      !url.searchParams.has("item")
  );
  await expect(
    page.getByRole("button", { name: "New item" }).first()
  ).toBeVisible();
  await expect(page.locator(`[data-row="${standaloneItemId}"]`)).toHaveCount(0);
  await expect(
    page.getByText("You don’t have access to this todo")
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "New item" }).first()
  ).toBeVisible();
  await expect(page.locator(`[data-row="${standaloneItemId}"]`)).toHaveCount(0);
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.screenshot({
      path: info.outputPath(`deleted-standalone-${theme}.png`),
    });
  }
});
