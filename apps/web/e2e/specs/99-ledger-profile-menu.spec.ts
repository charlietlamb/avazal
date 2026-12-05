import { expect, type Page, test } from "@playwright/test";

const PROFILE_MENU = /^Profile menu for /;
const COMMAND_MENU = /^Command menu/;
const SIGN_OUT = /^Sign out /;

const openProfileMenu = async (page: Page) => {
  const trigger = page.getByRole("button", { name: PROFILE_MENU });
  await trigger.click();
  return page.getByRole("menu");
};

test("opens Ledger profile actions with keyboard navigation", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: PROFILE_MENU });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveCount(4);
  await expect(menu.getByRole("menuitem", { name: SIGN_OUT })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("profile-menu-desktop.png"),
  });

  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(menu).toBeHidden();

  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "Edit profile" })
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Settings" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: COMMAND_MENU })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Command menu" })
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Search commands" })
  ).toBeFocused();
  await page.keyboard.press("Escape");

  const profileMenu = await openProfileMenu(page);
  await profileMenu.getByRole("menuitem", { name: "Edit profile" }).click();
  await expect(page).toHaveURL("/settings/profile");
});

test("keeps the profile menu reachable on narrow screens and opens Settings", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  const sidebar = page.getByRole("button", { name: "Toggle sidebar" });
  await sidebar.click();
  const menu = await openProfileMenu(page);
  await expect(menu).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: testInfo.outputPath("profile-menu-narrow.png"),
  });
  await menu.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL("/settings/general");
  await expect(sidebar).toHaveAttribute("aria-pressed", "false");
});

test("signs the current account out through the existing dashboard flow", async ({
  page,
}) => {
  await page.goto("/");
  const menu = await openProfileMenu(page);
  const navigation = page.waitForEvent("framenavigated", {
    predicate: (frame) => frame === page.mainFrame(),
  });
  await menu.getByRole("menuitem", { name: SIGN_OUT }).click();
  await navigation;
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: PROFILE_MENU })).toHaveCount(0);
});
