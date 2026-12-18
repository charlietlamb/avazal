import type { SidebarPage } from "@avazal/schema/chat/api/read";
import { scopesFor } from "@avazal/schema/providers/capability";
import { expect, type Page, test } from "@playwright/test";
import { chatSidebar } from "../chat";
import { SLACK, SLACK_CONTROL, slackControl, slackWorkspaceId } from "../slack";
import { gmailControl } from "../support";

const STAMP = Date.now();
const GMAIL = `ona.slack.${STAMP}@northwind.example`;
const ONBOARDING_USER = "U0ONBOARDING";
const ONBOARDING_CHANNEL = "C0ONBOARDING";
const PAGE_LOAD_MS = 20_000;
const SYNC_TIMEOUT_MS = 60_000;
const HISTORY_PACE_MS = 800;
const LEGACY_WELCOME = "/w/welcome?step=google";
const MAILBOXES = "/w/settings/mailboxes";
const GOOGLE_PROMPTS = /Gmail|Google shows|Connect your Google account/;
const CHANNEL_ROW = /^onboarding-qa\b/;
const CHANNEL_TWO = /^onboarding-qa 2\b/;
const CHANNEL_UNREAD = /^onboarding-qa \d/;
const CONNECTED = /is connected$/;
const SETTINGS_ITEM = /^Settings\b/;
const VIDEO_DIR = process.env.E2E_VIDEO_DIR;
const SHOTS = process.env.E2E_SHOT_DIR;

test.describe.configure({ mode: "serial" });
test.skip(!SLACK_CONTROL, "needs the Slack fake (E2E_SLACK_PORT)");

let page: Page;

const shot = async (name: string) => {
  if (SHOTS) {
    await page.screenshot({
      animations: "disabled",
      path: `${SHOTS}/${name}.png`,
    });
  }
};

test.beforeAll(async ({ browser }) => {
  const baseURL = test.info().project.use.baseURL;
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 900 },
    colorScheme: process.env.E2E_COLOR_SCHEME === "light" ? "light" : "dark",
    ...(VIDEO_DIR
      ? { recordVideo: { dir: VIDEO_DIR, size: { width: 1440, height: 900 } } }
      : {}),
  });
  page = await context.newPage();
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: new URL(baseURL ?? "").origin },
    data: {
      email: `ona.slack.${STAMP}@avazal.test`,
      password: "correct-horse-battery-staple",
      name: "Ona Slackfirst",
    },
  });
  expect(signedUp.status()).toBe(200);
  await slackControl("/user", {
    id: ONBOARDING_USER,
    name: "onboarding-qa",
    realName: "Onboarding QA",
    email: GMAIL,
  });
  await slackControl("/conversation", {
    id: ONBOARDING_CHANNEL,
    kind: "private_channel",
    name: "onboarding-qa",
    members: [ONBOARDING_USER, SLACK.bob],
  });
  await slackControl("/consent-as", { user: ONBOARDING_USER });
  const second = Math.floor(Date.now() / 1000) + 1;
  for (const micros of ["123001", "123002", "123003"]) {
    await slackControl("/post", {
      channel: ONBOARDING_CHANNEL,
      user: SLACK.bob,
      text: `<@${ONBOARDING_USER}> onboarding burst ${micros}`,
      blocks: [
        {
          type: "rich_text",
          elements: [
            {
              type: "rich_text_section",
              elements: [
                { type: "user", user_id: ONBOARDING_USER },
                { type: "text", text: ` onboarding burst ${micros}` },
              ],
            },
          ],
        },
      ],
      ts: `${second}.${micros}`,
    });
  }
  await slackControl("/mark", {
    channel: ONBOARDING_CHANNEL,
    user: ONBOARDING_USER,
    ts: `${second}.123001`,
  });
  await slackControl("/pace", {
    method: "conversations.history",
    intervalMs: HISTORY_PACE_MS,
  });
});

test.afterAll(async () => {
  await slackControl("/pace", {
    method: "conversations.history",
    intervalMs: null,
  });
  await slackControl("/consent-as", { user: SLACK.alice });
  await gmailControl("/sign-in-as", { email: null });
  await page.context().close();
});

test("a fresh account only sees Slack onboarding, including old Google links", async () => {
  for (const path of ["/w", "/w/calendar", LEGACY_WELCOME]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "Connect your Slack" })
    ).toBeVisible({ timeout: PAGE_LOAD_MS });
    await expect(page.getByText(GOOGLE_PROMPTS)).toHaveCount(0);
  }
  await expect(
    page.getByText("Encrypted at rest. Only your team can see your messages.")
  ).toBeVisible();
  await expect(page.locator("[data-design=sidebar]")).toHaveCount(0);
  await shot("1-connect-slack");
});

test("Continue with Slack runs the consent and lands on the connected step", async () => {
  await page.getByRole("button", { name: "Continue with Slack" }).click();
  await page.waitForURL((url) => url.pathname === "/w/welcome", {
    timeout: PAGE_LOAD_MS,
  });
  await expect(page.getByRole("heading", { name: CONNECTED })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(page.getByText(GOOGLE_PROMPTS)).toHaveCount(0);
  await shot("2-slack-connected");
});

test("an old Google step link still opens Slack chat without Gmail", async () => {
  await page.goto(LEGACY_WELCOME);
  await expect(page.getByRole("heading", { name: CONNECTED })).toBeVisible({
    timeout: PAGE_LOAD_MS,
  });
  await expect(page.getByText(GOOGLE_PROMPTS)).toHaveCount(0);

  await page.getByRole("link", { name: "Open Avazal" }).click();
  await page.waitForURL((url) => url.pathname === "/w/chat");
  await expect(page.locator("[data-design=chat-sidebar]")).toBeVisible({
    timeout: PAGE_LOAD_MS,
  });
  await shot("4-slack-without-google");
});

test("the first Slack sidebar keeps both mentions after a same-millisecond read", async () => {
  test.setTimeout(120_000);
  const workspace = await slackWorkspaceId(page);
  await page.goto("/w/settings/slack-import");
  const history = page.getByRole("combobox", { name: "Import history from" });
  await expect(
    history.getByText("Only channels I pick", { exact: true })
  ).toBeVisible();
  const joined = page.getByRole("switch", { name: "Import #onboarding-qa" });
  const unjoined = page.getByRole("switch", { name: "Import #general" });
  await expect(joined).toBeEnabled({ timeout: SYNC_TIMEOUT_MS });
  await expect(joined).not.toBeChecked();
  await history.click();
  const imported = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      new URL(response.url()).pathname ===
        `/v1/chat/workspaces/${workspace}/import`
  );
  await page.getByRole("option", { name: "All channels" }).click();
  expect((await imported).status()).toBe(204);
  await expect(
    history.getByText("All channels", { exact: true })
  ).toBeVisible();
  await expect(joined).toBeChecked();
  await expect(joined).toBeDisabled();
  await expect(unjoined).toBeVisible();
  await expect(unjoined).not.toBeChecked();
  await expect(page.getByText("Loading from Slack…")).toHaveCount(0, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await shot("5-import-all");
  const importedCounts = async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspace}`
    );
    if (!response.ok()) {
      return response.status();
    }
    const sidebar: SidebarPage = await response.json();
    const row = sidebar.rows.find(
      ({ conversation }) => conversation.externalId === ONBOARDING_CHANNEL
    );
    return row && { mentions: row.mentions, unread: row.unread };
  };
  await expect
    .poll(importedCounts, { timeout: SYNC_TIMEOUT_MS })
    .toEqual({ mentions: 2, unread: 2 });
  await page.goto(`/w/chat?workspace=${workspace}&tab=all`);
  const channel = chatSidebar(page).getByRole("link", { name: CHANNEL_ROW });
  await expect(channel).toHaveAccessibleName(CHANNEL_TWO, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await shot("6-imported-unreads");

  await channel.click();
  const middle = page
    .getByRole("article")
    .filter({ hasText: "onboarding burst 123002" });
  await expect(middle).toBeVisible();
  await expect(channel).not.toHaveAccessibleName(CHANNEL_UNREAD);
  await middle.hover();
  await middle.getByRole("button", { name: "More actions" }).click();
  const marked = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/v1/realtime/read" &&
      response.request().postDataJSON().unread === true
  );
  await page.getByRole("menuitem", { name: "Mark unread" }).click();
  expect((await marked).status()).toBe(204);
  await expect.poll(importedCounts).toEqual({ mentions: 2, unread: 2 });
  await expect(channel).toHaveAccessibleName(CHANNEL_TWO);
  await expect(page.locator("[data-new-line]")).toBeVisible();
  await expect(
    page.locator("[data-index]:has([data-new-line]) + [data-index]")
  ).toContainText("onboarding burst 123002");
  await shot("7-marked-unread");
});

test("explicit Gmail settings still asks for mail and calendar and connects", async () => {
  await page.getByRole("button", { name: "Account and status" }).click();
  await page.getByRole("menuitem", { name: SETTINGS_ITEM }).click();
  await page.getByRole("link", { name: "Connected accounts" }).click();
  await expect(page.getByText("No mailboxes yet")).toBeVisible();
  await shot("8-gmail-settings");
  await gmailControl("/sign-in-as", { email: GMAIL });
  const [consent] = await Promise.all([
    page.waitForRequest("**/o/oauth2/v2/auth?*", { timeout: PAGE_LOAD_MS }),
    page.getByRole("button", { name: "Connect Gmail" }).first().click(),
  ]);
  const requested = new URL(consent.url()).searchParams.get("scope");
  expect((requested ?? "").split(" ").toSorted()).toEqual(
    [...scopesFor(["mail", "calendar"])].toSorted()
  );
  await page.waitForURL((url) => url.pathname === MAILBOXES, {
    timeout: PAGE_LOAD_MS,
  });
  await expect(page.getByText(GMAIL, { exact: true })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await shot("9-gmail-connected");
});
