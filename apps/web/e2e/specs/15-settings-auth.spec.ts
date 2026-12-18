import { expect, type Page, test } from "@playwright/test";
import { stackQuery, toasts } from "../support";

const MAILBOXES_URL = /\/w\/settings\/mailboxes$/;
const DRAFTS_URL = /\/w\/settings\/drafts$/;
const PROFILE_URL = /\/w\/settings\/profile$/;
const MEMBERS_URL = /\/w\/settings\/members$/;
const DISCARD = /^Discard/;
const COLD_LOAD_MS = 30_000;

const atLanding = (url: URL) =>
  url.pathname === "/" && !url.searchParams.has("error");

const settingsSave = (page: Page) =>
  page.locator("[data-design=settings-save]");

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("A cancelled Google sign-in returns to the landing page and says so", async ({
    page,
  }) => {
    await page.goto("/w");
    const origin = new URL(page.url()).origin;
    const started = await page.request.post("/api/auth/sign-in/social", {
      headers: { origin },
      data: {
        provider: "google",
        callbackURL: "/w/inbox",
        errorCallbackURL: "/",
      },
    });
    const { url } = (await started.json()) as { url: string };
    const state = new URL(url).searchParams.get("state");
    await page.goto(
      `/api/auth/callback/google?error=access_denied&state=${state}`
    );
    await expect(page).toHaveURL(atLanding, { timeout: COLD_LOAD_MS });
    await expect(
      toasts(page).filter({ hasText: "Google sign-in was cancelled" })
    ).toBeVisible();
  });

  test("A stale Google sign-in returns to the landing page", async ({
    page,
  }) => {
    await page.goto("/api/auth/callback/google?code=stale&state=stale");
    await expect(page).toHaveURL(atLanding, { timeout: COLD_LOAD_MS });
    await expect(
      toasts(page).filter({ hasText: "Google sign-in didn't finish" })
    ).toBeVisible();
  });
});

test("A stale Gmail connect lands on Connected accounts with a toast", async ({
  page,
}) => {
  await page.goto("/api/auth/oauth2/callback/gmail?code=stale&state=stale");
  await expect(page).toHaveURL(MAILBOXES_URL);
  await expect(
    toasts(page).filter({ hasText: "Gmail couldn't be connected" })
  ).toBeVisible();
});

test("A session that lost its workspace still lists the member on Members", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  const origin = new URL(baseURL ?? "").origin;
  const email = `heal.${Date.now()}@personal.example`;
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { email, password: "correct-horse-battery-staple", name: "Hal Heal" },
  });
  expect(signedUp.status()).toBe(200);
  const [user] = await stackQuery<{ id: string }>(
    `SELECT id FROM "user" WHERE email = $1`,
    [email]
  );
  await stackQuery("DELETE FROM member WHERE user_id = $1", [user?.id]);
  await stackQuery(
    "UPDATE session SET active_organization_id = NULL WHERE user_id = $1",
    [user?.id]
  );

  await page.route("**/v1/chat/providers", (route) =>
    route.fulfill({ json: { connectable: [] } })
  );
  await page.goto("/w/settings/members");
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Role" })).toContainText(
    "Owner"
  );
  await context.close();
});

test("A workspace rename that fails says so next to the field", async ({
  page,
}) => {
  await page.goto("/w/settings/organization");
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue("Avazal Test");
  await name.fill("   ");
  await expect(page.getByText("Can't be empty")).toBeVisible();
  await page.route("**/api/auth/organization/update", (route) =>
    route.fulfill({ status: 500, body: "{}" })
  );
  await name.fill("Avazal Renamed");
  await name.press("Enter");
  await expect(page.getByText("Couldn't save", { exact: true })).toBeVisible();
  await expect(name).toHaveValue("Avazal Renamed");

  await page.unroute("**/api/auth/organization/update");
  for (const next of ["Avazal Renamed", "Avazal Test"]) {
    await name.fill(next);
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/auth/organization/update") &&
        response.ok()
    );
    await name.press("Enter");
    await saved;
    await expect(page.getByText("Couldn't save", { exact: true })).toHaveCount(
      0
    );
    await expect(settingsSave(page)).toBeDisabled();
    await page.reload();
    await expect(name).toHaveValue(next);
  }
});

test("Draft instructions save from the keyboard", async ({ page }) => {
  await page.goto("/w/settings/drafts");
  const instructions = page.getByLabel("Instructions");
  const original = await instructions.inputValue();
  for (const next of ["Short and warm. Sign off with Charlie.", original]) {
    await instructions.fill(next);
    await expect(settingsSave(page)).toBeEnabled();
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/v1/mail/settings/ai") &&
        response.request().method() !== "GET" &&
        response.ok()
    );
    await instructions.press("ControlOrMeta+s");
    await saved;
    await expect(settingsSave(page)).toBeDisabled();
    await page.reload();
    await expect(instructions).toHaveValue(next);
  }
});

test("The command menu opens from settings and jumps between sections", async ({
  page,
}) => {
  await page.goto("/w/settings/profile");
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await expect(menu).toBeVisible();
  await menu.getByRole("combobox").fill("Draft settings");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(DRAFTS_URL);
  await expect(menu).toHaveCount(0);
});

test("An invite is sent, then accepted once the email is verified", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = `invitee.${Date.now()}@avazal.test`;
  await page.goto("/w/settings/members");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Invite a teammate" });
  await dialog.getByLabel("Role").click();
  await expect(page.getByRole("option", { name: "Admin" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Owner" })).toHaveCount(0);
  await page.getByRole("option", { name: "Member" }).click();
  await dialog.getByLabel("Email").fill(email.toUpperCase());
  await dialog.getByLabel("Email").press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(email)).toBeVisible();
  const [invite] = await stackQuery<{ id: string }>(
    "SELECT id FROM invitation WHERE email = $1 AND status = 'pending'",
    [email]
  );

  expect(invite?.id).toBeTruthy();
  const invitePath = `/w/accept-invite/${invite?.id}`;
  await page.goto(invitePath);
  await expect(
    page.getByRole("heading", { name: "This invite is for a different email" })
  ).toBeVisible({ timeout: COLD_LOAD_MS });
  await expect(
    page.getByRole("button", { name: "Accept and join" })
  ).toHaveCount(0);

  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const invitee = await context.newPage();
  const origin = new URL(baseURL ?? "").origin;
  const credentials = { email, password: "correct-horse-battery-staple" };
  const signedUp = await invitee.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: { ...credentials, name: "Ivy Invitee" },
  });
  expect(signedUp.ok()).toBe(true);
  await invitee.goto(invitePath);
  await expect(
    invitee.getByRole("heading", { name: "Confirm your email to join" })
  ).toBeVisible();
  await expect(
    invitee.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();

  await context.clearCookies();
  await stackQuery(`UPDATE "user" SET email_verified = true WHERE email = $1`, [
    email,
  ]);
  const signedIn = await invitee.request.post("/api/auth/sign-in/email", {
    headers: { origin },
    data: credentials,
  });
  expect(signedIn.ok()).toBe(true);
  await invitee.reload();
  await expect(
    invitee.getByRole("heading", { name: "Join Avazal Test" })
  ).toBeVisible();
  await invitee.getByRole("button", { name: "Accept and join" }).click();
  await invitee.waitForURL((url) => url.pathname === "/w/chat");
  const access = await invitee.request.get("/v1/access");
  expect(access.ok()).toBe(true);
  const joined = await stackQuery<{ organization_id: string; role: string }>(
    `SELECT m.role, m.organization_id FROM member m JOIN "user" u ON u.id = m.user_id JOIN organization o ON o.id = m.organization_id WHERE u.email = $1 AND o.name = 'Avazal Test'`,
    [email]
  );
  expect(joined).toEqual([
    { role: "member", organization_id: expect.any(String) },
  ]);
  const session = await invitee.request.get("/api/auth/get-session");
  expect(await session.json()).toMatchObject({
    session: { activeOrganizationId: joined[0]?.organization_id },
  });
  await context.close();
  await stackQuery(
    `DELETE FROM member WHERE user_id = (SELECT id FROM "user" WHERE email = $1)`,
    [email]
  );
});

const INVITATION_HEADING = /^Join /;

test("An accepted invite retries opening the workspace without accepting twice", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = `invite-retry.${Date.now()}@avazal.test`;
  const origin = new URL(baseURL ?? "").origin;
  const headers = { origin };
  const response = await page.request.post(
    "/api/auth/organization/invite-member",
    {
      headers,
      data: { email, role: "member" },
    }
  );
  expect(response.ok()).toBe(true);
  const { id, organizationId } = (await response.json()) as {
    id: string;
    organizationId: string;
  };
  expect(organizationId).toBeTruthy();
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const invitee = await context.newPage();
  const signedUp = await invitee.request.post("/api/auth/sign-up/email", {
    headers,
    data: {
      email,
      password: "correct-horse-battery-staple",
      name: "Ivy Invitee",
    },
  });
  expect(signedUp.ok()).toBe(true);
  await stackQuery(`UPDATE "user" SET email_verified = true WHERE email = $1`, [
    email,
  ]);
  await invitee.request.get("/api/auth/get-session?disableCookieCache=true");
  await invitee.goto(`/w/accept-invite/${id}`);
  await expect(
    invitee.getByRole("heading", { name: INVITATION_HEADING })
  ).toBeVisible({
    timeout: COLD_LOAD_MS,
  });
  let acceptCalls = 0;
  await invitee.route("**/api/auth/organization/accept-invitation", (route) => {
    acceptCalls += 1;
    return route.continue();
  });
  await invitee.route(
    "**/api/auth/organization/set-active",
    (route) => route.fulfill({ status: 503, json: { message: "Try again" } }),
    { times: 1 }
  );
  await invitee.getByRole("button", { name: "Accept and join" }).click();
  await expect(invitee.getByRole("alert")).toContainText(
    "Couldn't open your workspace"
  );
  await expect(invitee.getByRole("button", { name: "Decline" })).toHaveCount(0);
  await invitee.getByRole("button", { name: "Retry" }).click();
  await invitee.waitForURL((url) => url.pathname === "/w/chat");
  expect(acceptCalls).toBe(1);
  const access = await invitee.request.get("/v1/access");
  expect(access.ok()).toBe(true);
  const joined = await stackQuery<{ organization_id: string; role: string }>(
    `SELECT m.role, m.organization_id FROM member m JOIN "user" u ON u.id = m.user_id WHERE u.email = $1 AND m.organization_id = $2`,
    [email, organizationId]
  );
  expect(joined).toEqual([{ role: "member", organization_id: organizationId }]);
  const session = await invitee.request.get("/api/auth/get-session");
  expect(await session.json()).toMatchObject({
    session: { activeOrganizationId: organizationId },
  });
  await context.close();
  await stackQuery(
    `DELETE FROM member WHERE user_id = (SELECT id FROM "user" WHERE email = $1)`,
    [email]
  );
});

test("Leaving a settings page with an unsaved edit asks first", async ({
  page,
}) => {
  await page.goto("/w/settings/profile");
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).not.toHaveValue("");
  await name.fill("Someone Else");
  const nav = page.getByRole("navigation", { name: "Settings" });
  await nav.getByRole("link", { name: "Members" }).click();
  const confirm = page.getByRole("dialog", {
    name: "Discard unsaved changes?",
  });
  await expect(confirm).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
  await expect(page).toHaveURL(PROFILE_URL);
  await expect(name).toHaveValue("Someone Else");

  await nav.getByRole("link", { name: "Members" }).click();
  await confirm.getByRole("button", { name: DISCARD }).click();
  await expect(page).toHaveURL(MEMBERS_URL);
});
