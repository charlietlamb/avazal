import { expect, type Page, test } from "@playwright/test";
import { fillNewTrigger } from "../ledger/support/new-trigger";

const SOURCE_DETAIL = /\/sources\/src_/;
const LOG_OPEN = /\/\?.*open=/;
const CHAIN_DETAIL = /\/chains\/ENG-/;
const TRIGGER_DETAIL = /\/triggers\/trg_/;
const ENG_412 = /ENG-412/;
const ENG_412_PAGE = /\/chains\/ENG-412$/;
const SOURCES_PARAM = /sources=/;
const DEPLOY_TRIAGE = /^Deploy failure triage/;
const WORKSPACE = /\/w$/;

const nav = (page: Page, name: string) =>
  page.getByRole("navigation").getByRole("link", { name, exact: true });

test.use({ viewport: { width: 1440, height: 900 } });

test("navigates the shell", async ({ page }) => {
  await page.goto("/");
  for (const [name, path] of [
    ["Chains", "/chains"],
    ["People", "/people"],
    ["Triggers", "/triggers"],
    ["Sources", "/sources"],
    ["Log", "/"],
  ] as const) {
    await nav(page, name).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
});

test("adds a source", async ({ page }) => {
  await page.goto("/sources");
  await page.getByRole("button", { name: "Add source" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Search sources").pressSequentially("web");
  await dialog.getByRole("button", { name: "Webhook" }).click();
  await expect(page).toHaveURL(SOURCE_DETAIL);
  await page.getByRole("button", { name: "Done" }).click();
  await nav(page, "Sources").click();
  await expect(page.getByText("Webhook").first()).toBeVisible();
});

test("filters the log and opens an event", async ({ page }) => {
  await page.goto("/");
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
  const create = page.getByRole("button", { name: "Create key" });
  await create.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Create key" });
  const name = dialog.getByRole("textbox", { name: "Name" });
  await expect(name).toBeFocused();
  await page.keyboard.type("Release bot");
  await page.keyboard.press("Tab");

  const expiry = dialog.getByRole("combobox", { name: "Expires" });
  await expect(expiry).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(expiry).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(expiry.getByText("Never", { exact: true })).toBeVisible();

  await page.keyboard.press("Tab");
  const events = dialog.getByRole("radiogroup", { name: "Events access" });
  await expect(events.getByRole("radio", { name: "Read" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(events.getByRole("radio", { name: "Write" })).toBeChecked();

  await dialog.getByRole("button", { name: "Create key" }).click();
  await expect(page.getByText("Key created")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Release bot")).toBeVisible();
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

test("links from the dashboard to the Workspace", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Workspace").click();
  await expect(page).toHaveURL(WORKSPACE);
});
