import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { LINK_TICKET_PATH } from "@avazal/schema/desktop/bridge";
import { expect, type Page, test } from "@playwright/test";
import { chatSidebar } from "../chat";
import { useFakeGoogleSignIn } from "../google-sign-in";
import { expectHydrated } from "../hydration";
import {
  disconnectSlackOf,
  openGeneral,
  SLACK,
  SLACK_CONTROL,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { gmailControl, stackQuery, toasts } from "../support";

const WORKSPACES = "/v1/chat/workspaces";
const SLACK_CONNECTED = /is connected$/;
const READY_MS = 30_000;
const NEW_SLACK_USER = "U0OPENSIGNUP";
const SHOTS = process.env.E2E_SHOT_DIR;

const shot = async (page: Page, name: string) => {
  if (SHOTS) {
    await page.screenshot({
      animations: "disabled",
      path: `${SHOTS}/${name}.png`,
    });
  }
};

test.use({ storageState: { cookies: [], origins: [] } });

const connectSlack = (page: Page) =>
  page.getByRole("button", { name: "Continue with Slack" });

const slackOnboarding = (page: Page) =>
  page.getByRole("heading", { name: "Connect your Slack" });

test.afterEach(async () => {
  await gmailControl("/sign-in-as", { email: null });
  if (SLACK_CONTROL) {
    await slackControl("/consent-as", { user: SLACK.alice });
  }
});

test("a new Google identity without a plan retries Slack consent and returns to usable chat", async ({
  page,
}) => {
  test.skip(!SLACK_CONTROL, "needs the Slack fake (E2E_SLACK_PORT)");
  test.setTimeout(180_000);
  const email = `new.${Date.now()}+waitlist@onboarding.test`;
  await useFakeGoogleSignIn(page, email);
  await page.goto("/w/chat");
  await expect(
    page.getByRole("heading", { name: "Sign in to Avazal" })
  ).toBeVisible();
  const google = page.getByRole("button", { name: "Continue with Google" });
  await expect(google).toHaveCount(1);
  await expectHydrated(google);
  await google.click();
  await expect(slackOnboarding(page)).toBeVisible({ timeout: READY_MS });
  await shot(page, "slack-setup");
  await expect(page.getByRole("button", { name: "Connect Gmail" })).toHaveCount(
    0
  );

  const [user] = await stackQuery<{ organization_id: string }>(
    'SELECT m.organization_id FROM member m JOIN "user" u ON u.id = m.user_id WHERE u.email = $1',
    [email]
  );
  expect(user?.organization_id).toBeTruthy();
  const autumn = await page.request.post(
    `${process.env.E2E_AUTUMN_URL}/v1/customers`,
    {
      data: { id: user?.organization_id, email },
    }
  );
  expect(await autumn.json()).toEqual({ products: [], features: {} });
  const empty = await page.request.get(WORKSPACES);
  expect(empty.status()).toBe(200);
  expect(await empty.json()).toEqual([]);

  await slackControl("/user", {
    id: NEW_SLACK_USER,
    name: "open-signup",
    realName: "Open Signup",
    email,
  });
  await slackControl("/join", { channel: SLACK.general, user: NEW_SLACK_USER });
  await slackControl("/consent-as", { user: NEW_SLACK_USER });
  await slackControl("/refuse-consent?error=invalid_scope", {});
  let linkStarts = 0;
  await page.route(`**${LINK_TICKET_PATH}`, async (route) => {
    linkStarts += 1;
    await new Promise<void>((resolve) => setTimeout(resolve, 250));
    await route.continue();
  });
  await expectHydrated(connectSlack(page));
  await connectSlack(page).dblclick();
  const rejected = toasts(page).filter({
    hasText: "Slack couldn't be connected",
  });
  await expect(rejected).toBeVisible({ timeout: READY_MS });
  expect(linkStarts).toBe(1);

  await slackControl("/refuse-consent", {});
  await rejected.getByRole("button", { name: "Retry" }).click();
  const cancelled = toasts(page).filter({
    hasText: "Slack access wasn't granted",
  });
  await expect(cancelled).toBeVisible({ timeout: READY_MS });
  await expect(connectSlack(page)).toBeEnabled();

  await cancelled.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByRole("heading", { name: SLACK_CONNECTED })
  ).toBeVisible({
    timeout: READY_MS,
  });
  await shot(page, "slack-connected");
  await page.getByRole("link", { name: "Open Avazal" }).click();
  await expect(chatSidebar(page)).toBeVisible();

  const workspace = await slackWorkspaceId(page);
  await expect
    .poll(
      async () => {
        const response = await page.request.get(WORKSPACES);
        if (!response.ok()) {
          return null;
        }
        const connections: readonly WorkspaceConnection[] =
          await response.json();
        return connections.find(
          ({ workspace: entry }) => entry.id === workspace
        );
      },
      { timeout: READY_MS }
    )
    .toMatchObject({
      workspace: { status: "live" },
      account: { status: "active" },
      sync: null,
    });
  await page.goto(`/w/chat?workspace=${workspace}&tab=all`);
  await expectHydrated(chatSidebar(page));
  await expect(
    page.getByRole("heading", { name: "You're all caught up" })
  ).toBeVisible();
  await expect(page.locator("[data-design=sidebar-full-sync]")).toHaveCount(0);
  const chooseHistory = chatSidebar(page).getByRole("link", {
    name: "Choose Slack history channels",
  });
  await expect(chooseHistory).toBeVisible();
  await shot(page, "slack-live-no-history");

  await chooseHistory.click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/w/settings/slack-import" &&
      url.searchParams.get("workspace") === workspace
  );
  const importGeneral = page.getByRole("switch", { name: "Import #general" });
  await expect(importGeneral).toBeEnabled({ timeout: READY_MS });
  const savedImport = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      new URL(response.url()).pathname.startsWith(
        `${WORKSPACES}/${workspace}/import/`
      )
  );
  await importGeneral.click();
  expect((await savedImport).ok()).toBe(true);
  await expect(importGeneral).toBeChecked();
  await expect(await openGeneral(page, workspace)).toBeEditable({
    timeout: READY_MS,
  });
  await shot(page, "slack-general");
  const apps = page.getByRole("navigation", { name: "Apps" });
  await apps.getByRole("link", { name: "Files" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/w/files");

  await page.goto("/");
  await expect(page).toHaveURL((url) => url.pathname === "/w/chat");
  await expect(chatSidebar(page)).toBeVisible();
  await expect(slackOnboarding(page)).toHaveCount(0);
  expect(await slackWorkspaceId(page)).toBe(workspace);
  await disconnectSlackOf(page);
});

test("Slack setup does not wait on billing or an existing Gmail mailbox", async ({
  page,
}) => {
  const signedIn = await page.request.post("/api/dev/sign-in");
  expect(signedIn.ok()).toBe(true);
  const mailboxes = await page.request.get("/v1/mail/mailboxes");
  expect(mailboxes.ok()).toBe(true);
  expect(await mailboxes.json()).not.toHaveLength(0);

  await page.route("**/v1/features", (route) => route.fulfill({ status: 503 }));
  await page.route("**/v1/chat/providers", (route) =>
    route.fulfill({ json: { connectable: ["slack"] } })
  );
  await page.route(`**${WORKSPACES}`, (route) => route.fulfill({ json: [] }));
  await page.goto("/w/chat");
  await expect(slackOnboarding(page)).toBeVisible({ timeout: READY_MS });
  await expect(connectSlack(page)).toBeEnabled();
});

test("a legacy pending request stays pending but no longer blocks entry", async ({
  page,
}) => {
  test.skip(!SLACK_CONTROL, "needs the Slack fake (E2E_SLACK_PORT)");
  const email = `pending.${Date.now()}+waitlist@legacy-onboarding.test`;
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: new URL(test.info().project.use.baseURL ?? "").origin },
    data: {
      email,
      password: "correct-horse-battery-staple",
      name: "Pending QA",
    },
  });
  expect(signedUp.status()).toBe(200);
  const pending = () =>
    stackQuery("SELECT status FROM access_requests WHERE email = $1", [email]);
  await stackQuery(
    `INSERT INTO access_requests (id, user_id, email, status, created_at)
     SELECT 'req_' || id, id, email, 'pending', now() FROM "user" WHERE email = $1`,
    [email]
  );
  expect(await pending()).toEqual([{ status: "pending" }]);

  await page.goto("/");
  await expect(slackOnboarding(page)).toBeVisible({ timeout: READY_MS });
  await expect(
    page.getByRole("heading", { name: "Request access" })
  ).toHaveCount(0);
  expect((await page.request.get(WORKSPACES)).status()).toBe(200);
  expect(await pending()).toEqual([{ status: "pending" }]);
});

test("opening a workspace deep link still requires signing in", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true })
  ).toBeVisible();
  await expect(page.getByText("Request access", { exact: true })).toHaveCount(
    0
  );
  await shot(page, "open-signup-landing");
  await page.goto("/w/chat?conversation=chcv_other");
  await expect(
    page.getByRole("heading", { name: "Sign in to Avazal" })
  ).toBeVisible();
  expect((await page.request.get(WORKSPACES)).status()).toBe(401);
});
