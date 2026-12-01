import { expect, test } from "@playwright/test";
import { prepareChat } from "../../../web/e2e/chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../../../web/e2e/slack";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const CHANNEL = "C0BROWSER";
const CANVAS = "Browser handoff notes";
const LIST = "Browser handoff list";
const TODO = "Hand the list to the browser";
const WEB_PROTOCOL = /^https?:$/;

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: {
      readonly externalId: string;
      readonly id: string;
    };
  }[];
}

let desktop: Desktop;
let path = "";
let listPath = "";
let workspace = "";
let channelId = "";
let canvasId = "";
let listId = "";

test.describe.configure({ mode: "serial", timeout: 300_000 });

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
    name: "handoff",
    members: [SLACK.alice, SLACK.bob],
  });
  const canvas = await slackControl<{ readonly id: string }>("/canvas", {
    title: CANVAS,
    html: `<h1>${CANVAS}</h1><p>Opened from the desktop.</p>`,
    markdown: "Opened from the desktop.",
    user: SLACK.alice,
  });
  await slackControl("/tab", {
    channel: CHANNEL,
    type: "canvas",
    fileId: canvas.id,
    label: CANVAS,
  });
  canvasId = canvas.id;
  const list = await slackControl<{ readonly id: string }>("/list", {
    title: LIST,
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
    ],
    items: [{ fields: { Col0: { text: TODO }, Col1: { checkbox: false } } }],
  });
  listId = list.id;
  await slackControl("/tab", {
    channel: CHANNEL,
    type: "list",
    fileId: listId,
    label: LIST,
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  const origin = process.env.E2E_WEB_URL ?? process.env.BETTER_AUTH_URL ?? "";
  await page.request.post(`${origin}/api/dev/sign-in`, { headers: { origin } });
  await page.goto(origin);
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.status()).toBeLessThan(300);
  workspace = workspaceId;
  path = `/${workspaceId}/v/canvas_${canvas.id}`;
  listPath = `/${workspaceId}/v/list_${listId}`;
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
  await expect(async () => {
    const response = await page.request.post("/v1/refs/resolve", {
      data: { urls: [path] },
    });
    expect(JSON.stringify(await response.json())).toContain(CANVAS);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
});

test.afterAll(async ({ browser }) => {
  await desktop?.app.close();
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("Open in browser hands the object's web link to the system browser", async () => {
  const { window } = desktop;
  await window.goto(`app://avazal${path}`);
  const frame = window.locator("[data-viewable=canvas]");
  await expect(
    frame.getByRole("heading", { name: CANVAS, exact: true })
  ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await frame.getByRole("button", { name: "More actions" }).click();
  await window.locator("[data-open-in-browser]").click();
  const opened = new URL(await desktop.nextExternalUrl());
  expect(opened.protocol).toMatch(WEB_PROTOCOL);
  expect(opened.pathname).toBe(path);
  expect(new URL(window.url()).pathname).toBe(path);
});

test("a channel canvas tab and to-do list tab open their web link in the system browser", async () => {
  const { window } = desktop;
  for (const [panel, web] of [
    [`canvas:${canvasId}`, path],
    [`list:${listId}`, listPath],
  ] as const) {
    await window.goto(
      `app://avazal/chat?workspace=${workspace}&conversation=${channelId}&panel=${panel}`
    );
    const actions = window.locator("[data-tab-actions]");
    await expect(actions.locator("[data-viewable-access=org]")).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await actions.getByRole("button", { name: "Open in browser" }).click();
    const opened = new URL(await desktop.nextExternalUrl());
    expect(opened.protocol).toMatch(WEB_PROTOCOL);
    expect(opened.pathname).toBe(web);
    expect(new URL(window.url()).pathname).toBe("/chat");
  }
});
