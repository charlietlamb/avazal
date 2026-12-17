import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const PAGES = ["Chains", "Log", "People", "Triggers", "Sources", "Settings"];
const SECTIONS = ["Activity", "Workspace", "Automate"];
const PROFILE_MENU = /^Profile menu for /;
const CHAINS_OPTION = /^Chains(?: ↵)?$/;
const CHAINS_PATH = /\/chains$/;
const PEOPLE_PATH = /\/people$/;
const COMMAND_MENU = "Command menu";

mockOnly();

for (const colorScheme of ["light", "dark"] as const) {
  test(`groups desktop navigation and preserves collapse in ${colorScheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme });
    await openLedger(page, "/log");

    const nav = page.getByRole("navigation", { name: "Dashboard" });
    const mainToggle = page.getByRole("main").getByRole("button", {
      name: "Toggle sidebar",
    });
    await expect(nav.getByRole("heading")).toHaveText(SECTIONS);
    await expect(nav.getByRole("link")).toHaveText(PAGES);
    await expect(
      nav.getByRole("link", { name: "Log", exact: true })
    ).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("button", { name: PROFILE_MENU })).toBeVisible();
    await nav.screenshot({
      path: info.outputPath(`sidebar-${colorScheme}-expanded.png`),
    });

    await expect(async () => {
      if (!(await mainToggle.isVisible())) {
        await page.keyboard.press("ControlOrMeta+b");
      }
      await expect(mainToggle).toHaveAttribute("aria-pressed", "false", {
        timeout: 1000,
      });
    }).toPass();
    await expect(nav).not.toBeInViewport();
    await page.screenshot({
      path: info.outputPath(`sidebar-${colorScheme}-collapsed.png`),
    });

    await mainToggle.click();
    await expect(nav).toBeInViewport();

    const search = page.getByRole("combobox", { name: "Search commands" });
    await expect(async () => {
      if (!(await search.isVisible())) {
        await page.keyboard.press("ControlOrMeta+k");
      }
      await expect(search).toBeFocused({ timeout: 1000 });
    }).toPass();
    const commands = page.getByRole("group", { name: "Go to" });
    const options = commands.getByRole("option");
    await expect(options).toHaveCount(PAGES.length);
    for (const [index, name] of PAGES.entries()) {
      await expect(options.nth(index)).toHaveAccessibleName(
        new RegExp(`^${name}(?: ↵)?$`)
      );
    }
    await commands.getByRole("option", { name: CHAINS_OPTION }).click();
    await expect(page).toHaveURL(CHAINS_PATH);
    await expect(
      nav.getByRole("link", { name: "Chains", exact: true })
    ).toHaveAttribute("aria-current", "page");
  });
}

test("mobile drawer follows the same order and closes on navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openLedger(page, "/log");

  const drawer = page.getByRole("dialog", { name: "Sidebar" });
  const nav = drawer.getByRole("navigation", { name: "Dashboard" });
  const toggle = page
    .getByRole("main")
    .getByRole("button", { name: "Toggle sidebar", pressed: false });
  await toggle.click();
  await expect(nav.getByRole("heading")).toHaveText(SECTIONS);
  await expect(nav.getByRole("link")).toHaveText(PAGES);
  await nav.getByRole("button", { name: PROFILE_MENU }).click();
  await expect(page.getByRole("menu")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");

  await nav.getByRole("button", { name: "Search", exact: true }).click();
  const menu = page.getByRole("dialog", { name: COMMAND_MENU });
  await expect(menu).toBeVisible();
  await expect(drawer).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  await toggle.click();
  await nav.getByRole("link", { name: "People" }).click();
  await expect(page).toHaveURL(PEOPLE_PATH);
  await expect(drawer).toBeHidden();
});
