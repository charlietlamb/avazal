import { expect, type Page, test } from "@playwright/test";
import { fillNewTrigger } from "../support/new-trigger";

const SOURCE_DETAIL = /\/sources\/src_/;
const LOG_OPEN = /\/log\?.*open=/;
const CHAIN_DETAIL = /\/chains\/ENG-/;
const TRIGGER_DETAIL = /\/triggers\/trg_/;
const SOURCE_CHIP = /^Source/;
const ENG_412 = /ENG-412/;
const ENG_412_PAGE = /\/chains\/ENG-412$/;
const SOURCES_PARAM = /sources=/;
const DEPLOY_TRIAGE = /^Deploy failure triage/;
const CHECK_EMAIL = /\/sign-in\/check-email\?/;
const SIGN_IN = /\/sign-in$/;
const PASSKEY = /\/passkey$/;
const WORKSPACES = /\/workspaces$/;
const LOG = /\/log$/;

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name, exact: true });

test("navigates the shell", async ({ page }) => {
  await page.goto("/log");
  for (const [name, path] of [
    ["Chains", "/chains"],
    ["People", "/people"],
    ["Triggers", "/triggers"],
    ["Sources", "/sources"],
    ["Log", "/log"],
  ] as const) {
    await nav(page, name).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
});

test("adds a source", async ({ page }) => {
  await page.goto("/sources");
  await page.getByRole("button", { name: "Add source" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Search sources").pressSequentially("sent");
  await dialog.getByRole("button", { name: "Sentry" }).click();
  await expect(page).toHaveURL(SOURCE_DETAIL);
  await nav(page, "Sources").click();
  await expect(page.getByText("Sentry").first()).toBeVisible();
});

test("filters the log and opens an event", async ({ page }) => {
  await page.goto("/log");
  await page.mouse.move(800, 500);
  await page.mouse.wheel(0, 6000);
  await page.mouse.wheel(0, -6000);
  await page.getByRole("button", { name: SOURCE_CHIP }).click();
  await page.getByRole("menuitemcheckbox", { name: "GitHub" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(SOURCES_PARAM);
  await page.getByPlaceholder("Search events").pressSequentially("1184");
  await page.getByText("#1184").first().click();
  await expect(page).toHaveURL(LOG_OPEN);
  await page.getByRole("link", { name: "Open chain" }).click();
  await expect(page).toHaveURL(CHAIN_DETAIL);
});

test("follows a chain", async ({ page }) => {
  await page.goto("/chains");
  await page.getByText(ENG_412).first().click();
  await expect(page).toHaveURL(ENG_412_PAGE);
  await page.mouse.wheel(0, 600);
  await page.getByRole("link", { name: "Priya approved" }).click();
  await expect(page).toHaveURL(LOG_OPEN);
});

test("links a person", async ({ page }) => {
  await page.goto("/people");
  await page.getByText("Priya Raman").first().click();
  const suggestion = page.getByText("Same person?");
  await expect(suggestion).toBeVisible();
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await expect(suggestion).toBeHidden();
});

test("creates a trigger and sees its run history", async ({ page }) => {
  await page.goto("/triggers");
  await page.getByRole("link", { name: "New trigger" }).click();
  await fillNewTrigger(page);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page).toHaveURL(TRIGGER_DETAIL);
  await page.getByRole("button", { name: "More" }).first().click();
  await page.getByRole("menuitem", { name: "Run now" }).click();
  await expect(page.getByText("Test run").first()).toBeVisible();
  await nav(page, "Triggers").click();
  await expect(page.getByRole("link", { name: DEPLOY_TRIAGE })).toBeVisible();
});

test("creates an API key", async ({ page }) => {
  await page.goto("/settings/api-keys");
  await page.getByRole("button", { name: "Create key" }).click();
  await page.getByLabel("Name").pressSequentially("Release bot");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create key" })
    .click();
  await expect(page.getByText("Key created")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Release bot")).toBeVisible();
});

test("signs in with an email link", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("charlie@autumn.dev");
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page).toHaveURL(CHECK_EMAIL);
  await expect(
    page.getByText("Sign-in link sent to charlie@autumn.dev")
  ).toBeVisible();
  await page.getByRole("link", { name: "Use a different email" }).click();
  await expect(page).toHaveURL(SIGN_IN);
});

test("signs in with Google, adds a passkey and joins a workspace", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(PASSKEY);
  await page.getByRole("button", { name: "Add passkey" }).click();
  await expect(page).toHaveURL(WORKSPACES);
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page).toHaveURL(LOG);
});

test("accepts an invite from the workspace list", async ({ page }) => {
  await page.goto("/workspaces");
  await page.getByRole("button", { name: "Accept invite" }).click();
  await expect(page).toHaveURL(LOG);
});

test("creates a workspace", async ({ page }) => {
  await page.goto("/workspaces");
  await page.getByRole("link", { name: "Create a workspace" }).click();
  await page.getByLabel("Workspace name").fill("Hatch");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(LOG);
});

test("manages passkeys and sessions in profile", async ({ page }) => {
  await page.goto("/settings/profile");
  await page.getByRole("button", { name: "Add passkey" }).click();
  await expect(page.getByText("Passkey", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "1Password actions" }).click();
  await page.getByRole("menuitem", { name: "Remove passkey" }).click();
  await expect(page.getByText("1Password")).toBeHidden();
  await page.getByRole("button", { name: "Safari on iOS actions" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByText("Safari on iOS")).toBeHidden();
  await page.getByRole("button", { name: "Sign out other sessions" }).click();
  await expect(page.getByText("Avazal for Mac")).toBeHidden();
  await expect(page.getByText("This device")).toBeVisible();
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Charlie L");
  await name.blur();
  await expect(
    page.getByRole("navigation").getByText("Charlie L")
  ).toBeVisible();
});

test("walks the settings pages", async ({ page }) => {
  await page.goto("/settings/general");
  const name = page.getByLabel("Workspace name");
  await name.fill("Acme Engineering");
  await name.blur();
  await page.getByLabel("Join by domain").click();
  for (const [label, path] of [
    ["Profile", "/settings/profile"],
    ["Members", "/settings/members"],
    ["People", "/settings/people"],
    ["API keys", "/settings/api-keys"],
    ["Data", "/settings/data"],
    ["General", "/settings/general"],
  ] as const) {
    await nav(page, label).click();
    await expect(page).toHaveURL(path);
  }
  await expect(page.getByLabel("Workspace name")).toHaveValue(
    "Acme Engineering"
  );
});
