import { scopesFor } from "@avazal/schema/providers/capability";
import { expect, type Page, test } from "@playwright/test";
import { SLACK_CONTROL, slackControl } from "../slack";
import { gmailControl } from "../support";

const STAMP = Date.now();
const GMAIL = `ona.slack.${STAMP}@northwind.example`;
const PAGE_LOAD_MS = 20_000;
const SYNC_TIMEOUT_MS = 60_000;
const HISTORY_PACE_MS = 800;
const CONNECTED = /is connected$/;
const VIDEO_DIR = process.env.E2E_VIDEO_DIR;
const SHOTS = process.env.E2E_SHOT_DIR;

test.describe.configure({ mode: "serial" });
test.skip(!SLACK_CONTROL, "needs the Slack fake (E2E_SLACK_PORT)");

let page: Page;

const shot = async (name: string) => {
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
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
  await gmailControl("/sign-in-as", { email: null });
  await page.context().close();
});

test("a fresh account opens on Connect your Slack, wherever it lands", async () => {
  for (const path of ["/", "/calendar"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "Connect your Slack" })
    ).toBeVisible({ timeout: PAGE_LOAD_MS });
  }
  await expect(
    page.getByText("Encrypted at rest. Only your team can see your messages.")
  ).toBeVisible();
  await expect(page.getByText("No Slack? Start with Gmail.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect Gmail" })).toHaveCount(
    1
  );
  await expect(page.locator("[data-design=sidebar]")).toHaveCount(0);
  await shot("1-connect-slack");
});

test("Continue with Slack runs the consent and lands on the connected step", async () => {
  await page.getByRole("button", { name: "Continue with Slack" }).click();
  await page.waitForURL((url) => url.pathname === "/welcome", {
    timeout: PAGE_LOAD_MS,
  });
  await expect(page.getByRole("heading", { name: CONNECTED })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(page.getByText("Gmail and Calendar")).toBeVisible();
  await expect(page.getByText("Google shows a one-time warning")).toBeVisible();
  await shot("2-slack-connected");
});

test("Add opens the Google step; Not now comes back", async () => {
  await page.getByRole("link", { name: "Add" }).click();
  await expect(
    page.getByRole("heading", { name: "Connect your Google account" })
  ).toBeVisible();
  await expect(
    page.getByText("Google shows a warning while Avazal is in review")
  ).toBeVisible();
  await shot("3-connect-google");
  await page.getByRole("link", { name: "Not now" }).click();
  await expect(page.getByRole("heading", { name: CONNECTED })).toBeVisible();
});

test("Continue with Google asks for mail and calendar and returns connected", async () => {
  await gmailControl("/sign-in-as", { email: GMAIL });
  await page.getByRole("link", { name: "Add" }).click();
  const consent = page.waitForRequest((request) =>
    request.url().includes("/o/oauth2/v2/auth")
  );
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const requested = new URL((await consent).url()).searchParams.get("scope");
  expect((requested ?? "").split(" ").toSorted()).toEqual(
    [...scopesFor(["mail", "calendar"])].toSorted()
  );
  await page.waitForURL((url) => url.pathname === "/welcome", {
    timeout: PAGE_LOAD_MS,
  });
  await expect(page.getByText("Connected", { exact: true })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("Open Avazal goes to chat, and the Slack import progress is still shown", async () => {
  await page.getByRole("link", { name: "Open Avazal" }).click();
  await page.waitForURL((url) => url.pathname === "/chat");
  await expect(page.locator("[data-design=chat-sidebar]")).toBeVisible({
    timeout: PAGE_LOAD_MS,
  });
  const progress = page.locator(
    "[data-design=sync-card], [data-design=sidebar-sync-strip], [data-design=sidebar-full-sync], [data-design=sidebar-full-sync-progress]"
  );
  await expect(progress.first()).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await shot("4-chat-sync-progress");
});
