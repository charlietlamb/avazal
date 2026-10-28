import { expect, type Page, test } from "@playwright/test";
import { Client } from "pg";
import { toasts } from "../support";

const MAILBOXES_URL = /\/settings\/mailboxes$/;
const DELETE_LABEL = /^Delete label/;
const LABELS_URL = /\/settings\/labels$/;
const PROFILE_URL = /\/settings\/profile$/;
const MEMBERS_URL = /\/settings\/members$/;
const DISCARD = /^Discard/;

const atLanding = (url: URL) =>
  url.pathname === "/" && !url.searchParams.has("error");

const atMailHome = (url: URL) => url.pathname === "/";

const settingsSave = (page: Page) =>
  page.locator("[data-design=settings-save]");

const sql = async (text: string, values: readonly unknown[]) => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, [...values])).rows;
  } finally {
    await client.end();
  }
};

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("A cancelled Google sign-in returns to the landing page and says so", async ({
    page,
  }) => {
    await page.goto("/");
    const origin = new URL(page.url()).origin;
    const started = await page.request.post("/api/auth/sign-in/social", {
      headers: { origin },
      data: {
        provider: "google",
        callbackURL: "/inbox",
        errorCallbackURL: "/",
      },
    });
    const { url } = (await started.json()) as { url: string };
    const state = new URL(url).searchParams.get("state");
    await page.goto(
      `/api/auth/callback/google?error=access_denied&state=${state}`
    );
    await expect(page).toHaveURL(atLanding);
    await expect(
      toasts(page).filter({ hasText: "Google sign-in was cancelled" })
    ).toBeVisible();
  });

  test("A stale Google sign-in returns to the landing page", async ({
    page,
  }) => {
    await page.goto("/api/auth/callback/google?code=stale&state=stale");
    await expect(page).toHaveURL(atLanding);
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
  const [user] = await sql(`SELECT id FROM "user" WHERE email = $1`, [email]);
  await sql("DELETE FROM member WHERE user_id = $1", [user.id]);
  await sql(
    "UPDATE session SET active_organization_id = NULL WHERE user_id = $1",
    [user.id]
  );

  await page.goto("/settings/members");
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Role" })).toContainText(
    "Owner"
  );
  await context.close();
});

test("A failed label delete keeps the confirm open and explains why", async ({
  page,
}) => {
  await page.goto("/settings/labels");
  await page.getByRole("button", { name: "Edit Intros" }).click();
  await page.route("**/v1/mail/labels/**", (route) =>
    route.request().method() === "DELETE"
      ? route.fulfill({ status: 500, body: "" })
      : route.continue()
  );
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const confirm = page.getByRole("dialog");
  await confirm.getByRole("button", { name: DELETE_LABEL }).click();
  await expect(
    toasts(page).filter({ hasText: "Something went wrong on our side" })
  ).toBeVisible();
  await expect(confirm).toBeVisible();
  await expect(
    confirm.getByRole("button", { name: DELETE_LABEL })
  ).toBeEnabled();
});

test("A workspace rename that fails says so next to the field", async ({
  page,
}) => {
  await page.goto("/settings/organization");
  const name = page.getByLabel("Name");
  await expect(name).toHaveValue("Avazal Test");
  await name.fill("   ");
  await expect(page.getByText("Can't be empty")).toBeVisible();
  await page.route("**/api/auth/organization/update", (route) =>
    route.fulfill({ status: 500, body: "{}" })
  );
  await name.fill("Avazal Renamed");
  await name.press("Enter");
  await expect(page.getByText("Couldn't save. Try again.")).toBeVisible();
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
    await expect(page.getByText("Couldn't save. Try again.")).toHaveCount(0);
    await expect(settingsSave(page)).toBeDisabled();
    await page.reload();
    await expect(name).toHaveValue(next);
  }
});

test("Draft instructions save from the keyboard", async ({ page }) => {
  await page.goto("/settings/drafts");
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
  await page.goto("/settings/profile");
  await expect(page.getByLabel("Name")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await expect(menu).toBeVisible();
  await menu.getByRole("combobox").fill("Manage labels");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(LABELS_URL);
  await expect(menu).toHaveCount(0);
});

test("An invite is sent, then accepted once the email is verified", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = `invitee.${Date.now()}@avazal.test`;
  await page.goto("/settings/members");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Invite a teammate" });
  await dialog.getByLabel("Email").fill(email.toUpperCase());
  await dialog.getByLabel("Email").press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(email)).toBeVisible();
  const [invite] = await sql(
    "SELECT id FROM invitation WHERE email = $1 AND status = 'pending'",
    [email]
  );

  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const invitee = await context.newPage();
  const origin = new URL(baseURL ?? "").origin;
  await invitee.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email,
      password: "correct-horse-battery-staple",
      name: "Ivy Invitee",
    },
  });
  await invitee.goto(`/accept-invite/${invite.id}`);
  await expect(
    invitee.getByRole("heading", { name: "Confirm your email to join" })
  ).toBeVisible();
  await expect(
    invitee.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();

  await sql(`UPDATE "user" SET email_verified = true WHERE email = $1`, [
    email,
  ]);
  await invitee.reload();
  await expect(
    invitee.getByRole("heading", { name: "Join Avazal Test" })
  ).toBeVisible();
  await invitee.getByRole("button", { name: "Accept and join" }).click();
  await invitee.waitForURL(atMailHome);
  const joined = await sql(
    `SELECT m.role FROM member m JOIN "user" u ON u.id = m.user_id JOIN organization o ON o.id = m.organization_id WHERE u.email = $1 AND o.name = 'Avazal Test'`,
    [email]
  );
  expect(joined).toEqual([{ role: "member" }]);
  await context.close();
  await sql(
    `DELETE FROM member WHERE user_id = (SELECT id FROM "user" WHERE email = $1)`,
    [email]
  );
});

test("Leaving a settings page with an unsaved edit asks first", async ({
  page,
}) => {
  await page.goto("/settings/profile");
  const name = page.getByLabel("Name");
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

test("A read that never answers gives up with a retry", async ({ page }) => {
  test.setTimeout(90_000);
  await page.route("**/v1/mail/senders", () => new Promise(() => undefined));
  await page.goto("/settings/senders");
  await expect(
    page.getByText("Couldn't load sender rules", { exact: true })
  ).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(
    page.getByText("Couldn't load sender rules", { exact: true })
  ).toBeVisible();
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
});

test("Leaving labels with an unsaved label edit asks first, and Escape cancels the edit", async ({
  page,
}) => {
  await page.goto("/settings/labels");
  await page.getByRole("button", { name: "Edit Intros" }).click();
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Intros renamed");
  const nav = page.getByRole("navigation", { name: "Settings" });
  await nav.getByRole("link", { name: "Members" }).click();
  const confirm = page.getByRole("dialog", { name: "Discard changes?" });
  await expect(confirm).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirm).toHaveCount(0);
  await expect(page).toHaveURL((url) => url.pathname === "/settings/labels");
  await expect(name).toHaveValue("Intros renamed");

  await name.press("Escape");
  await expect(page.getByText("Intros renamed")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit Intros" })).toBeVisible();
  await nav.getByRole("link", { name: "Members" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(page).toHaveURL(MEMBERS_URL);
});
