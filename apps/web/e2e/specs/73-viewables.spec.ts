import { expect, type Locator, type Page, test } from "@playwright/test";
import { PRODUCT_TITLE } from "../../src/lib/site/public-site";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";
import {
  disconnectSlack,
  linkSlack,
  linkSlackSignIn,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  signInWithSlack,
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
const LIST = "Launch";
const EMPTY_LIST = "Launch retro";
const LONG_CANVAS = "Launch runbook";
const LONG_LINE = "Runbook step";
const SIGNED_OUT = { storageState: { cookies: [], origins: [] } };

interface AccessBody {
  readonly level: string;
  readonly levels: readonly string[];
  readonly share: { readonly token: string } | null;
}

let canvasId = "";
let listId = "";
let itemId = "";
let standaloneItemId = "";
let workspaceId = "";
let channelId = "";
let emptyListId = "";
let longCanvasId = "";

const canvasPath = () => `/w/${workspaceId}/v/canvas_${canvasId}`;
const todoPath = (id = itemId) => `/w/${workspaceId}/v/todo_${listId}_${id}`;
const listPath = () => `/w/${workspaceId}/v/list_${listId}`;
const accessApi = (id: string) => `/v1/viewables/${id}/access`;

const setLevel = async (
  page: Page,
  id: string,
  level: "org" | "public"
): Promise<AccessBody> => {
  const response = await page.request.put(accessApi(id), { data: { level } });
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
};

const posted = (page: Page) =>
  page.locator("[data-message]", { hasText: MESSAGE });

const card = (page: Page, kind: "canvas" | "todo") =>
  posted(page).locator(`[data-viewable-card=${kind}]`);

const frame = (page: Page, kind: "canvas" | "list" | "todo") =>
  page.locator(`[data-viewable=${kind}]`);

const paneOf = (page: Page, kind: "canvas" | "todo") =>
  page.locator("[data-pane-card]", { has: frame(page, kind) });

const SHARE_LINK = /share\//;

const shareButton = (scope: Locator) =>
  scope.getByRole("button", { name: "Share", exact: true });

const settled = (locator: Locator) =>
  locator.evaluate((node) =>
    Promise.all(
      node.getAnimations({ subtree: true }).map((motion) => motion.finished)
    )
  );

const openChannel = async (page: Page) => {
  await page.goto(`/w/chat?workspace=${workspaceId}&conversation=${channelId}`);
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
    title: LIST,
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
  const empty = await slackControl<SeededList>("/list", {
    title: EMPTY_LIST,
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
    ],
    items: [],
  });
  emptyListId = empty.id;
  await slackControl("/tab", {
    channel: CHANNEL,
    type: "list",
    fileId: emptyListId,
    label: EMPTY_LIST,
  });
  const steps = Array.from(
    { length: 60 },
    (_, index) => `<h2>${LONG_LINE} ${index}</h2><p>${CANVAS_TEXT}</p>`
  ).join("");
  const long = await slackControl<{ readonly id: string }>("/canvas", {
    title: LONG_CANVAS,
    html: `<h1>${LONG_CANVAS}</h1>${steps}`,
    markdown: steps,
    user: SLACK.alice,
  });
  longCanvasId = long.id;
  await slackControl("/tab", {
    channel: CHANNEL,
    type: "canvas",
    fileId: longCanvasId,
    label: LONG_CANVAS,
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
  await linkSlackSignIn(page);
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
    await expect(shareButton(pane)).toHaveAttribute(
      "data-viewable-access",
      "org",
      { timeout: SYNC_TIMEOUT_MS }
    );
    const copy = pane.getByRole("button", { name: "Copy", exact: true });
    await expect(copy).toHaveCount(1);
    await expect(pane.locator("[data-frame-actions]")).toBeHidden();
    await expect(
      pane.getByRole("link", { name: "Open in new tab" })
    ).toHaveAttribute("href", new RegExp(`${canvasPath()}$`));
    await page.screenshot({
      path: info.outputPath(`panel-canvas-${theme}.png`),
    });
    await copy.click();
    const copyMenu = page.locator("[data-copy-menu]");
    await expect(
      copyMenu.getByRole("menuitem", { name: "Copy Markdown" })
    ).toBeVisible();
    await settled(copyMenu);
    await page.screenshot({
      path: info.outputPath(`panel-canvas-copy-${theme}.png`),
    });
    await page.keyboard.press("Escape");
    await shareButton(pane).click();
    const popover = page.locator("[data-share-popover]");
    await expect(popover.locator("[data-share-link]")).toHaveValue(
      new RegExp(`${canvasPath()}$`)
    );
    await settled(popover);
    await page.screenshot({
      path: info.outputPath(`panel-canvas-share-${theme}.png`),
    });
    await page.keyboard.press("Escape");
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

const tabActions = (page: Page) => page.locator("[data-tab-actions]");

const channelTabs = () =>
  [
    { panel: `canvas:${canvasId}`, path: canvasPath(), markdown: true },
    { panel: `list:${listId}`, path: listPath(), markdown: false },
  ] as const;

for (const theme of ["dark", "light"] as const) {
  test(`a channel canvas tab and to-do list tab share, copy and open on the web · ${theme}`, async ({
    context,
    page,
  }, info) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.emulateMedia({ colorScheme: theme });
    for (const { markdown, panel, path } of channelTabs()) {
      const kind = panel.split(":")[0];
      await page.goto(
        `/w/chat?workspace=${workspaceId}&conversation=${channelId}&panel=${panel}`
      );
      const actions = tabActions(page);
      const share = shareButton(actions);
      await expect(share).toHaveAttribute("data-viewable-access", "org", {
        timeout: SYNC_TIMEOUT_MS,
      });
      await expect(
        actions.getByRole("link", { name: "Open in new tab" })
      ).toHaveAttribute("href", new RegExp(`${path}$`));
      await expect(
        actions.getByRole("link", { name: "Open in Slack" })
      ).toHaveCount(0);
      await page.screenshot({
        path: info.outputPath(`channel-${kind}-header-${theme}.png`),
      });
      await actions.getByRole("button", { name: "Copy", exact: true }).click();
      const copyMenu = page.locator("[data-copy-menu]");
      await expect(
        copyMenu.getByRole("menuitem", { name: "Copy link" })
      ).toBeVisible();
      await expect(
        copyMenu.getByRole("menuitem", { name: "Copy Markdown" })
      ).toHaveCount(markdown ? 1 : 0);
      await settled(copyMenu);
      await page.screenshot({
        path: info.outputPath(`channel-${kind}-copy-${theme}.png`),
      });
      await copyMenu.getByRole("menuitem", { name: "Copy link" }).click();
      await expect(
        actions.getByRole("button", { name: "Copied" })
      ).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
        new RegExp(`${path}$`)
      );
      if (markdown) {
        await actions.getByRole("button", { name: "Copied" }).click();
        await copyMenu.getByRole("menuitem", { name: "Copy Markdown" }).click();
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toContain(CANVAS_TEXT);
      }
      const [opened] = await Promise.all([
        context.waitForEvent("page"),
        actions.getByRole("link", { name: "Open in new tab" }).click(),
      ]);
      await expect(opened).toHaveURL(new RegExp(`${path}$`));
      await opened.close();
      await share.click();
      const popover = page.locator("[data-share-popover]");
      const link = popover.locator("[data-share-link]");
      await expect(link).toHaveValue(new RegExp(`${path}$`));
      await expect(popover.locator("[data-share-reset]")).toHaveCount(0);
      await popover.locator("[data-share-level=public]").click();
      await expect(share).toHaveAttribute("data-viewable-access", "public");
      await expect(link).toHaveValue(SHARE_LINK);
      await expect(popover.locator("[data-share-reset]")).toBeVisible();
      await settled(popover);
      await page.screenshot({
        path: info.outputPath(`channel-${kind}-share-${theme}.png`),
      });
      await popover.locator("[data-share-level=org]").click();
      await expect(share).toHaveAttribute("data-viewable-access", "org");
      await page.keyboard.press("Escape");
      await actions.getByRole("button", { name: "More actions" }).click();
      await expect(page.getByRole("menuitem", { name: "Share…" })).toHaveCount(
        0
      );
      await expect(
        page.getByRole("menuitem", { name: "Open in Slack" })
      ).toBeVisible();
      if (markdown) {
        await expect(
          page.getByRole("menuitem", { name: "Export Markdown" })
        ).toBeVisible();
      }
      await page.keyboard.press("Escape");
    }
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
      frame(page, "todo").locator("[data-design=todo-page-title]")
    ).toHaveText(TODO, { timeout: SYNC_TIMEOUT_MS });
    await page.screenshot({ path: info.outputPath(`web-todo-${theme}.png`) });
  });
}

const openRow = async (page: Page) => {
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${channelId}&panel=list:${listId}`
  );
  const target = page.locator(`[data-row="${itemId}"]`);
  await expect(target).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  return target;
};

const expectNewTab = async (page: Page, before: number) => {
  await expect(page.locator("[data-tab-id]")).toHaveCount(before + 1);
  await expect(page).toHaveURL((url) => url.pathname === todoPath());
  await expect(
    frame(page, "todo").locator("[data-design=todo-page-title]")
  ).toHaveText(TODO, { timeout: SYNC_TIMEOUT_MS });
};

test("a to-do row's Open in new tab opens its link in a new tab", async ({
  page,
}) => {
  const target = await openRow(page);
  const tabs = await page.locator("[data-tab-id]").count();
  await target.hover();
  await target.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Open in new tab" }).click();
  await expectNewTab(page, tabs);
});

test("O on a to-do row opens its link in a new tab", async ({ page }) => {
  const target = await openRow(page);
  const tabs = await page.locator("[data-tab-id]").count();
  await target.locator('[data-design="todo-title"] button[data-cell]').focus();
  await page.keyboard.press("o");
  await expectNewTab(page, tabs);
});

test("a to-do row's Open page opens the page inside the shell", async ({
  page,
}, info) => {
  const target = await openRow(page);
  await target.hover();
  await target.getByRole("button", { name: "Item actions" }).click();
  const started = Date.now();
  await page.getByRole("menuitem", { name: "Open page" }).click();
  const activity = page.locator("[data-design=todo-page-activity]");
  await expect(activity).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  info.annotations.push({
    type: "warm-open-ms",
    description: String(Date.now() - started),
  });
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/w/chat" && url.searchParams.get("full") === "true"
  );
  await expect(page.locator("[data-design=todo-page-title]")).toHaveText(TODO);
  await expect(chatSidebar(page)).toBeVisible();
  await expect(activity.getByRole("tab")).toHaveText(["Activity", "Changes"]);
  await page.screenshot({ path: info.outputPath("todo-page.png") });
  await activity.getByRole("tab", { name: "Changes" }).click();
  await expect(activity.getByText("No changes yet.")).toBeVisible();
  await expect(page.getByText("Message", { exact: true })).toHaveCount(0);
  await activity.getByRole("tab", { name: "Activity" }).click();
  await page.getByRole("button", { name: "Item actions" }).first().click();
  await expect(
    page.getByRole("menuitem", { name: "Copy Avazal link" })
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Open in new tab" })
  ).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Open page" })).toHaveCount(
    0
  );
});

const expectStill = async (page: Page) => {
  await settle(page);
  const shifts = await takeShifts(page);
  expect(layoutScore(shifts), shiftReport(shifts)).toBe(0);
};

test("the canvas and to-do pages hold still from first paint", async ({
  page,
}) => {
  await recordShifts(page);
  await page.goto(canvasPath());
  await expect(
    frame(page, "canvas").getByText(CANVAS_TEXT).first()
  ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await expectStill(page);
  await page.goto(todoPath());
  await expect(
    frame(page, "todo").locator("[data-design=todo-page-title]")
  ).toHaveText(TODO, { timeout: SYNC_TIMEOUT_MS });
  await expectStill(page);
});

const openTab = async (page: Page, index: number) => {
  await recordShifts(page);
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${channelId}&panel=${channelTabs()[index]?.panel}`
  );
  await expect(shareButton(tabActions(page))).toHaveAttribute(
    "data-viewable-access",
    "org",
    { timeout: SYNC_TIMEOUT_MS }
  );
  await expectStill(page);
};

for (const [index, kind] of ["canvas", "list"].entries()) {
  test(`the channel ${kind} tab holds still from first paint`, async ({
    page,
  }) => {
    await openTab(page, index);
  });
}

test("the copy menu and share levels hold still", async ({ page }) => {
  await openTab(page, 0);
  const actions = tabActions(page);
  await actions.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.locator("[data-copy-menu]")).toBeVisible();
  await expectStill(page);
  await page.keyboard.press("Escape");
  await shareButton(actions).click();
  const popover = page.locator("[data-share-popover]");
  const height = await popover.evaluate(
    (node) => node.getBoundingClientRect().height
  );
  await popover.locator("[data-share-level=public]").click();
  await expect(popover.locator("[data-share-reset]")).toBeVisible();
  await expectStill(page);
  expect(
    await popover.evaluate((node) => node.getBoundingClientRect().height)
  ).toBe(height);
  await popover.locator("[data-share-level=org]").click();
  await expect(shareButton(actions)).toHaveAttribute(
    "data-viewable-access",
    "org"
  );
  await expectStill(page);
  expect(
    await popover.evaluate((node) => node.getBoundingClientRect().height)
  ).toBe(height);
  await page.keyboard.press("Escape");
});

for (const { kind, path, theme, title, content } of [
  {
    kind: "canvas",
    path: canvasPath,
    theme: "dark",
    title: CANVAS,
    content: CANVAS_TEXT,
  },
  {
    kind: "canvas",
    path: canvasPath,
    theme: "light",
    title: CANVAS,
    content: CANVAS_TEXT,
  },
  { kind: "todo", path: todoPath, theme: "light", title: TODO, content: TODO },
  { kind: "list", path: listPath, theme: "light", title: LIST, content: TODO },
] as const) {
  test(`a signed-out member link returns to the ${kind} after sign-in · ${theme}`, async ({
    browser,
  }, info) => {
    const context = await browser.newContext({
      ...SIGNED_OUT,
      colorScheme: theme,
    });
    const page = await context.newPage();
    const returnPath = `${path()}/?from=Slack&filter=a%20b&filter=c`;

    if (kind === "canvas" && theme === "dark") {
      await page.goto("/home");
      await expect(page).toHaveURL((url) => url.pathname === "/w");
      await expect(
        page.getByRole("heading", {
          name: PRODUCT_TITLE,
        })
      ).toBeVisible();
      await page.goto("/w/chat");
      await expect(
        page.getByRole("heading", { name: "Sign in to Avazal" })
      ).toBeVisible();
    }

    const response = await page.goto(returnPath);
    expect(await response?.text()).toContain("Sign in to view this");
    await expect(
      page.getByRole("heading", { name: "Sign in to view this" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Continue with Google" })
    ).toBeVisible();
    expect(await page.content()).not.toContain(title);
    await expect(page).toHaveURL(returnPath);
    await expect(frame(page, kind)).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`sign-in-${theme}.png`) });
    const resolved = await page.request.post("/v1/refs/resolve", {
      data: { urls: [path()] },
    });
    expect(resolved.ok()).toBe(false);

    await signInWithSlack(page, returnPath);
    await expect(
      frame(page, kind).getByText(content, { exact: true }).first()
    ).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await page.screenshot({
      path: info.outputPath(`after-slack-${theme}.png`),
    });
    await context.close();
  });
}

test("the web link is denied to someone outside the workspace", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/w");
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
  await expect(
    page.getByRole("heading", { name: "You need access" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Request access" })
  ).toBeEnabled();
  expect(await page.content()).not.toContain(CANVAS);
  await expect(page.getByText(CANVAS_TEXT)).toHaveCount(0);
  await expect(frame(page, "canvas")).toHaveCount(0);
  for (const id of [
    `canvas_${canvasId}`,
    `list_${listId}`,
    `todo_${listId}_${itemId}`,
  ]) {
    expect((await page.request.get(accessApi(id))).status()).toBe(404);
    expect(
      (
        await page.request.put(accessApi(id), { data: { level: "public" } })
      ).status()
    ).toBe(404);
    expect((await page.request.post(`${accessApi(id)}/reset`)).status()).toBe(
      404
    );
  }
  await context.close();
});

test("a canvas, a list and a to-do are Org by default and never Just me", async ({
  page,
}) => {
  await page.goto(canvasPath());
  for (const id of [
    `canvas_${canvasId}`,
    `list_${listId}`,
    `todo_${listId}_${itemId}`,
  ]) {
    const access: AccessBody = await (
      await page.request.get(accessApi(id))
    ).json();
    expect(access).toMatchObject({
      level: "org",
      levels: ["org", "public"],
      share: null,
    });
    const refused = await page.request.put(accessApi(id), {
      data: { level: "private" },
    });
    expect(refused.status()).toBe(403);
  }
});

for (const theme of ["dark", "light"] as const) {
  test(`the whole list opens as its own page for a member · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(listPath());
    const list = frame(page, "list");
    await expect(
      list.locator("header").getByRole("heading", { name: LIST, exact: true })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(list.getByText(TODO).first()).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(shareButton(list)).toHaveAttribute(
      "data-viewable-access",
      "org"
    );
    await page.screenshot({ path: info.outputPath(`web-list-${theme}.png`) });
  });
}

for (const theme of ["dark", "light"] as const) {
  test(`a canvas, a list and a to-do go Public read-only, and leaving Public kills the link · ${theme}`, async ({
    browser,
    page,
  }, info) => {
    await page.goto(canvasPath());
    const ids = {
      canvas: `canvas_${canvasId}`,
      list: `list_${listId}`,
      todo: `todo_${listId}_${itemId}`,
    } as const;
    const links = new Map<keyof typeof ids, string>();
    for (const [kind, id] of Object.entries(ids)) {
      const { share } = await setLevel(page, id, "public");
      links.set(kind as keyof typeof ids, `/share/${share?.token ?? ""}`);
    }
    const context = await browser.newContext(SIGNED_OUT);
    const visitor = await context.newPage();
    await visitor.emulateMedia({ colorScheme: theme });
    await visitor.goto(links.get("canvas") ?? "");
    const canvas = visitor.locator("[data-shared-viewable=canvas]");
    await expect(
      visitor.getByRole("button", { name: "Continue with Google" })
    ).toHaveCount(0);
    await expect(canvas.getByText(CANVAS_TEXT)).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(visitor.locator("header [data-made-with]")).toHaveText(
      "Made with Avazal"
    );
    await expect(canvas.locator("[data-document-byline]")).toBeVisible();
    await expect(visitor.getByText("launch", { exact: true })).toHaveCount(0);
    await visitor.screenshot({
      path: info.outputPath(`public-canvas-${theme}.png`),
    });
    await visitor.setViewportSize({ width: 390, height: 844 });
    await visitor.screenshot({
      path: info.outputPath(`public-canvas-mobile-${theme}.png`),
    });
    await visitor.setViewportSize({ width: 1280, height: 800 });
    const refused: string[] = [];
    visitor.on("response", (response) => {
      if (response.status() === 401) {
        refused.push(new URL(response.url()).pathname);
      }
    });
    await visitor.goto(links.get("list") ?? "");
    const list = visitor.locator("[data-shared-viewable=list]");
    await expect(list.getByText(TODO).first()).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(list.getByText(STANDALONE_TODO).first()).toBeVisible();
    await expect(visitor.getByRole("button", { name: "New item" })).toHaveCount(
      0
    );
    await expect(visitor.getByRole("textbox")).toHaveCount(0);
    await list.getByText(TODO).first().click({ button: "right" });
    await expect(visitor.getByRole("menuitem", { name: "Rename" })).toHaveCount(
      0
    );
    await visitor.keyboard.press("Escape");
    await expect(visitor.getByText("You're signed out")).toHaveCount(0);
    expect(refused).toEqual([]);
    await visitor.screenshot({
      path: info.outputPath(`public-list-${theme}.png`),
    });
    await visitor.goto(links.get("todo") ?? "");
    const todo = visitor.locator("[data-shared-viewable=todo]");
    await expect(
      todo.getByRole("heading", { name: TODO, exact: true })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(todo.locator("[data-shared-status=open]")).toBeVisible();
    await expect(visitor.getByRole("textbox")).toHaveCount(0);
    await expect(visitor.getByText("Comment")).toHaveCount(0);
    await visitor.screenshot({
      path: info.outputPath(`public-todo-${theme}.png`),
    });
    for (const id of Object.values(ids)) {
      expect((await setLevel(page, id, "org")).share).toBeNull();
    }
    for (const link of links.values()) {
      await visitor.goto(link);
      await expect(
        visitor.getByText("This link isn’t available")
      ).toBeVisible();
      expect(await visitor.content()).not.toContain(CANVAS);
      expect(
        (
          await visitor.request.get(`/v1${link.replace("/share", "/shared")}`)
        ).status()
      ).toBe(404);
    }
    await visitor.screenshot({
      path: info.outputPath(`public-dead-link-${theme}.png`),
    });
    await context.close();
  });
}

test("resetting a public link kills the old one and keeps the page public", async ({
  browser,
  page,
}) => {
  const id = `canvas_${canvasId}`;
  const before = (await setLevel(page, id, "public")).share?.token ?? "";
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(canvasPath());
  const share = shareButton(frame(page, "canvas"));
  await expect(share).toHaveAttribute("data-viewable-access", "public");
  await share.click();
  const popover = page.locator("[data-share-popover]");
  const link = popover.getByRole("textbox", { name: "Link", exact: true });
  await expect(link).toHaveValue(new RegExp(`/share/${before}$`));
  await popover.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(popover.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    new RegExp(`/share/${before}$`)
  );
  const reset = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `${accessApi(id)}/reset` &&
      response.request().method() === "POST"
  );
  await popover.getByRole("button", { name: "Reset link" }).click();
  const response = await reset;
  expect(response.status()).toBe(200);
  const after: AccessBody = await response.json();
  expect(after.level).toBe("public");
  expect(after.share?.token).not.toBe(before);
  await expect(link).toHaveValue(new RegExp(`/share/${after.share?.token}$`));
  await expect(
    popover.getByRole("button", { name: "Copy link", exact: true })
  ).toBeEnabled();
  const context = await browser.newContext(SIGNED_OUT);
  const visitor = await context.newPage();
  expect((await visitor.request.get(`/v1/shared/${before}`)).status()).toBe(
    404
  );
  await visitor.goto(`/share/${after.share?.token ?? ""}`);
  await expect(
    visitor.locator("[data-shared-viewable=canvas]").getByText(CANVAS_TEXT)
  ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await setLevel(page, id, "org");
  await context.close();
});

for (const theme of ["dark", "light"] as const) {
  test(`edge states: loading, an empty list and a long canvas · ${theme}`, async ({
    browser,
    page,
  }, info) => {
    await page.goto(canvasPath());
    const tokens = new Map<string, string>();
    for (const id of [`list_${emptyListId}`, `canvas_${longCanvasId}`]) {
      await expect(async () => {
        const { share } = await setLevel(page, id, "public");
        tokens.set(id, share?.token ?? "");
      }).toPass({ timeout: SYNC_TIMEOUT_MS });
    }
    const context = await browser.newContext(SIGNED_OUT);
    const visitor = await context.newPage();
    await visitor.emulateMedia({ colorScheme: theme });
    const held = Promise.withResolvers<void>();
    await visitor.route("**/v1/shared/*", async (route) => {
      await held.promise;
      await route.continue();
    });
    await visitor.goto(`/share/${tokens.get(`list_${emptyListId}`) ?? ""}`);
    await expect(visitor.locator("[data-shared-loading]")).toBeVisible();
    expect(await visitor.content()).not.toContain(EMPTY_LIST);
    await visitor.screenshot({
      path: info.outputPath(`public-loading-${theme}.png`),
    });
    held.resolve();
    const list = visitor.locator("[data-shared-viewable=list]");
    await expect(
      list.getByRole("heading", { name: EMPTY_LIST, exact: true })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(list.locator("[data-list-meta]")).toContainText("0 items");
    await visitor.screenshot({
      path: info.outputPath(`public-empty-list-${theme}.png`),
    });
    await visitor.goto(`/share/${tokens.get(`canvas_${longCanvasId}`) ?? ""}`);
    const long = visitor.locator("[data-shared-viewable=canvas]");
    await expect(long.getByText(`${LONG_LINE} 59`)).toBeAttached({
      timeout: SYNC_TIMEOUT_MS,
    });
    const scroller = long.locator(".overflow-y-auto").first();
    expect(
      await scroller.evaluate((node) => node.scrollHeight > node.clientHeight)
    ).toBe(true);
    await long.getByText(`${LONG_LINE} 59`).scrollIntoViewIfNeeded();
    await expect(visitor.locator("header [data-made-with]")).toBeVisible();
    await visitor.screenshot({
      path: info.outputPath(`public-long-canvas-${theme}.png`),
    });
    for (const id of tokens.keys()) {
      await setLevel(page, id, "org");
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
  const todo = frame(page, "todo");
  await expect(todo.locator("[data-design=todo-page-title]")).toHaveText(
    STANDALONE_TODO,
    { timeout: SYNC_TIMEOUT_MS }
  );
  await todo.getByRole("button", { name: "Item actions" }).first().click();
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
      url.pathname === "/w/chat" &&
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
