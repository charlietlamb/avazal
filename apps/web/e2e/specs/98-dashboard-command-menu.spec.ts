import { expect, type Page, test } from "@playwright/test";
import { expectHydrated } from "../hydration";
import { mockOnly } from "../ledger/support/tier";
import { signInWithTestOrg } from "../support";

const LOADED = 60_000;

const menu = (page: Page) => page.getByRole("dialog", { name: "Command menu" });

const pressMenuKey = async (page: Page) => {
  const search = menu(page).getByRole("combobox", { name: "Search commands" });
  await expect(async () => {
    if (!(await search.isVisible())) {
      await page.keyboard.press("ControlOrMeta+k");
    }
    await expect(search).toBeFocused({ timeout: 1000 });
  }).toPass();
};

const openWithKeys = async (page: Page) => {
  await page.goto("/log");
  await expect(
    page.getByRole("heading", { level: 1, name: "Log", exact: true })
  ).toBeVisible({ timeout: LOADED });
  await pressMenuKey(page);
};

test.beforeEach(async ({ page }) => {
  await signInWithTestOrg(page);
});

test("⌘K opens the menu and jumps to a page", async ({ page }) => {
  mockOnly();
  await openWithKeys(page);
  await expect(
    menu(page).getByRole("option", { name: "Chains" })
  ).toBeVisible();
  await expect(
    menu(page).getByRole("option", { name: "Sign out" })
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("command-menu-desktop.png"),
  });
  await page.keyboard.type("triggers");
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeHidden();
  await expect(page).toHaveURL((url) => url.pathname === "/triggers");
  await pressMenuKey(page);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(menu(page)).toBeHidden();
});

test("searching finds a chain and searches events", async ({ page }) => {
  mockOnly();
  await openWithKeys(page);
  await page.keyboard.type("backfill slack");
  const chain = menu(page).getByRole("option", {
    name: "Backfill Slack history",
  });
  await expect(chain).toBeVisible({ timeout: LOADED });
  await page.screenshot({
    path: test.info().outputPath("command-menu-search.png"),
  });
  await chain.click();
  await expect(page).toHaveURL((url) => url.pathname.startsWith("/chains/"));
  await expect(
    page.getByRole("heading", { level: 2, name: "Backfill Slack history" })
  ).toBeVisible({ timeout: LOADED });
  await pressMenuKey(page);
  await page.keyboard.type("deploy");
  await menu(page)
    .getByRole("option", { name: 'Search events for "deploy"' })
    .click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/log" && url.searchParams.get("q") === "deploy"
  );
});

test("on a phone the sidebar search opens the menu", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/log");
  const toggle = page
    .getByRole("main")
    .getByRole("button", { name: "Toggle sidebar", pressed: false });
  await expectHydrated(toggle);
  await toggle.click();
  await page
    .getByRole("dialog", { name: "Sidebar" })
    .getByRole("button", { name: "Search", exact: true })
    .click();
  await expect(menu(page)).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("command-menu-phone.png"),
  });
  await menu(page).getByRole("option", { name: "Profile" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/settings/profile");
});
