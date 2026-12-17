import { expect, type Page, test } from "@playwright/test";
import { mockOnly } from "../ledger/support/tier";

mockOnly();

const SOURCE_DETAIL = /\/sources\/src_/;
const LOG_OPEN = /\/log\?.*open=/;
const CHAIN_DETAIL = /\/chains\/ENG-/;
const ENG_412 = /ENG-412/;
const ENG_412_PAGE = /\/chains\/ENG-412$/;
const SOURCES_PARAM = /sources=/;
const DEPLOY_TRIAGE = /Deploy failure triage/;
const DEPLOY_PROMPT =
  "Deploy failure triage. When a production deploy fails, DM me a short fix plan.";

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name, exact: true });

test.use({ viewport: { width: 1440, height: 900 } });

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
  await page.getByRole("button", { name: "Webhook", exact: true }).click();
  await expect(page).toHaveURL(SOURCE_DETAIL);
  await page.getByRole("button", { name: "Done" }).click();
  await nav(page, "Sources").click();
  await expect(page.getByText("Webhook").first()).toBeVisible();
});

test("filters the log and opens an event", async ({ page }) => {
  await page.goto("/log");
  await page.mouse.move(800, 500);
  await page.mouse.wheel(0, 6000);
  await page.mouse.wheel(0, -6000);
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("menuitem", { name: "Source" }).click();
  await page.getByRole("menuitemcheckbox", { name: "GitHub" }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(SOURCES_PARAM);
  await page
    .getByPlaceholder("Search events")
    .pressSequentially("Ledger ingest");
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

test("creates a deploy trigger in the shared trigger UI and retries a run", async ({
  page,
}) => {
  await page.goto("/triggers");
  await page.getByRole("button", { name: "New trigger" }).click();
  const dialog = page.getByRole("dialog", { name: "New trigger" });
  const note = dialog.getByRole("textbox", { name: "Describe a trigger" });
  await note.click();
  await page.keyboard.type(DEPLOY_PROMPT);
  await dialog.locator('[data-design="when-chip"]').click();
  await page.getByRole("menuitem", { name: "GitHub" }).click();
  await page.getByRole("menuitem", { name: "Deploys" }).click();
  const production = page.getByRole("menuitemcheckbox", {
    name: "Deployed to production",
  });
  await production.click();
  await expect(production).toBeChecked();
  await dialog.getByText("New trigger", { exact: true }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Create trigger" }).click();
  await expect(
    page
      .locator('[data-design="trigger-row"]')
      .filter({ hasText: DEPLOY_TRIAGE })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open Production deploys", exact: true })
    .click();
  const history = page.locator('[data-design="pane-runs"]');
  await expect(history.getByRole("heading", { name: "Runs" })).toBeVisible();
  await expect(
    history.getByText("#shipped", { exact: false }).first()
  ).toBeVisible();
  await expect(history.getByRole("link", { name: "All runs" })).toHaveCount(0);
  const unsent = history.locator(
    '[data-design="pane-run"][data-status="failed"]'
  );
  await expect(unsent).toHaveCount(1);
  await expect(
    unsent.getByText("The Avazal bot can’t post in this channel")
  ).toBeVisible();
  await unsent.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(unsent).toHaveCount(0);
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

test("manages passkeys and the name in profile", async ({ page }) => {
  await page.goto("/settings/profile");
  await page.getByRole("button", { name: "Add passkey" }).click();
  await expect(page.getByText("Passkey", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "1Password actions" }).click();
  await page.getByRole("menuitem", { name: "Remove passkey" }).click();
  await expect(page.getByText("1Password")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Sign out other sessions" })
  ).toHaveCount(0);
  const name = page.getByLabel("Name", { exact: true });
  await name.fill("Charlie L");
  await name.blur();
  await expect(
    page.getByRole("navigation").getByText("Charlie L")
  ).toBeVisible();
});

test("manages sessions on their own page", async ({ page }) => {
  await page.goto("/settings/sessions");
  await expect(
    page.getByRole("heading", { name: "Sessions" }).first()
  ).toBeVisible();
  await page.getByRole("button", { name: "Safari on iOS actions" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByText("Safari on iOS")).toBeHidden();
  await page.getByRole("button", { name: "Sign out other sessions" }).click();
  await expect(page.getByText("Avazal for Mac")).toBeHidden();
  await expect(page.getByText("This device")).toBeVisible();
});

test("settings shows no buttons that do nothing", async ({ page }, info) => {
  const main = page.locator("main");
  await page.goto("/settings/general");
  await expect(page.getByLabel("Workspace name")).toBeVisible();
  for (const name of ["Replace", "Delete"]) {
    await expect(main.getByRole("button", { name })).toHaveCount(0);
  }
  await page.goto("/settings/profile");
  await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
  await expect(main.getByRole("button", { name: "Replace" })).toHaveCount(0);
  await page.goto("/settings/members");
  const invite = main
    .locator("div")
    .filter({ hasText: "lena@autumn.dev" })
    .last();
  await expect(invite).toContainText("Member");
  await expect(invite.getByRole("button", { name: "Resend" })).toHaveCount(0);
  await expect(page.getByLabel("Role for lena@autumn.dev")).toHaveCount(0);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`members-${scheme}.png`) });
  }
});

test("walks the settings pages", async ({ page }) => {
  await page.goto("/settings/general");
  const name = page.getByLabel("Workspace name");
  await name.fill("Acme Engineering");
  await name.blur();
  await page.getByLabel("Join by domain").click();
  for (const [label, path] of [
    ["Profile", "/settings/profile"],
    ["Sessions", "/settings/sessions"],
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
