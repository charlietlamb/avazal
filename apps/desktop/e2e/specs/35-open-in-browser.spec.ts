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
const WEB_PROTOCOL = /^https?:$/;

let desktop: Desktop;
let path = "";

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
  path = `/${workspaceId}/v/canvas_${canvas.id}`;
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
