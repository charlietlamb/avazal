import { expect, test } from "@playwright/test";

const WORKSPACE = "Avazal Test";
const MEMBERS = /\d+ members?/;
const ACCOUNT_BUTTON = /^Account(?: and status)?$/;
const SETTINGS_MENU_ITEM = /^Settings/;
const ORGANIZATION_SETTINGS = /\/settings\/organization/;

test("the rail opens with the workspace logo and its menu", async ({
  page,
}) => {
  await page.goto("/");
  const rail = page.getByRole("navigation", { name: "Apps" });
  const logo = rail.getByRole("button", { name: `${WORKSPACE} workspace` });
  await expect(logo).toBeVisible();
  await expect(logo).toHaveText("A");
  await page.screenshot({ path: test.info().outputPath("rail.png") });

  await logo.click();
  const menu = page.getByRole("menu");
  await expect(menu.getByText(WORKSPACE, { exact: true })).toBeVisible();
  await expect(menu.getByText(MEMBERS)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("menu.png") });

  await menu.getByRole("menuitem", { name: "Workspace settings" }).click();
  await expect(page).toHaveURL(ORGANIZATION_SETTINGS);
});

test("the account menu no longer lists workspaces", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("button")
    .last()
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(
    page.getByRole("menu").getByText("Workspaces", { exact: true })
  ).toHaveCount(0);
});

test("the chat account menu opens Profile settings", async ({ page }) => {
  await page.goto("/chat");
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("button", { name: ACCOUNT_BUTTON })
    .click();
  await page.getByRole("menuitem", { name: SETTINGS_MENU_ITEM }).click();
  await expect(
    page.getByRole("heading", { name: "Profile", exact: true })
  ).toBeVisible();
});
