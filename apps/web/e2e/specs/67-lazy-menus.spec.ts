import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const SEEDED = "Offsite dates are locked: 12 to 14 March in Lisbon.";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const openDesign = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  await expect(composer(page, "Message #design")).toBeVisible();
};

const headerMore = (page: Page) =>
  page.getByRole("main").getByRole("button", { name: "More" }).first();

test("a closed menu renders a plain trigger until it is approached", async ({
  page,
}) => {
  await openDesign(page);
  const more = headerMore(page);
  await expect(more).toHaveAttribute("aria-haspopup", "menu");
  await expect(more).not.toHaveAttribute("id");
  await more.hover();
  await expect(more).toHaveAttribute("id");
  await more.click();
  await expect(
    page.getByRole("menuitem", { name: "Channel details" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(more).toBeFocused();
});

test("pressing a dormant trigger opens its menu in one go", async ({
  page,
}) => {
  await openDesign(page);
  const more = headerMore(page);
  await expect(more).not.toHaveAttribute("id");
  await more.dispatchEvent("pointerdown", { button: 0 });
  await expect(
    page.getByRole("menuitem", { name: "Channel details" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(more).toBeFocused();
});

test("a menu opens from the keyboard and returns focus to its trigger", async ({
  page,
}) => {
  await openDesign(page);
  const more = headerMore(page);
  await more.focus();
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute("id");
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(menu.locator("[data-highlighted]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
});

test("a tooltip-wrapped message menu still shows its tooltip and opens", async ({
  page,
}) => {
  await openChat(page);
  await sidebarLink(page, "general").click();
  const row = message(page, SEEDED);
  await row.hover();
  const more = row.getByRole("button", { name: "More actions" });
  await more.hover({ position: { x: 4, y: 4 } });
  await more.hover();
  await expect(more).toHaveAttribute("data-popup-open");
  await more.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("sidebar context menus and the controlled composer menu still open", async ({
  page,
}) => {
  await openDesign(page);
  await sidebarLink(page, "design").click({ button: "right" });
  await expect(
    page.getByRole("menuitem", { name: "Channel details" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(chatSidebar(page)).toBeVisible();

  await page
    .getByRole("main")
    .getByRole("button", { name: "More", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("menuitem", { name: "Upload from computer" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
});
