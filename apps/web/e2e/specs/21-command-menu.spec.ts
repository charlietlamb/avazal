import { expect, type Locator, type Page, test } from "@playwright/test";
import { openTab, threadRow } from "../support";

const THREAD_URL = /thread=/;
const CALENDAR_URL = /\/w\/calendar/;
const MONTH_URL = /view=month/;
const CONVERSATION_URL = /conversation=chcv_/;
const SEARCH_URL = /view=search/;
const DESIGN_CHANNEL = /^design/;
const QUERY_URL = /q=pricing/;
const SEARCH_ROW = 'Search messages for "pricing"';

const HYDRATED_MS = 1000;

const commandMenu = (page: Page) =>
  page.getByRole("dialog", { name: "Command menu" });

const ESCAPED = /[.*+?^${}()|[\]\\]/g;

const option = (menu: Locator, label: string) =>
  menu.getByRole("option", {
    name: new RegExp(`^${label.replace(ESCAPED, "\\$&")}( |$)`),
  });

const openMenu = async (page: Page) => {
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(commandMenu(page)).toBeVisible({ timeout: HYDRATED_MS });
  }).toPass();
  return commandMenu(page);
};

const openDevChat = async (page: Page) => {
  await page.goto("/dev/chat?state=design");
  await expect(page.locator("[data-design=chat-sidebar]")).toBeVisible();
};

test("mail: ⌘K toggles the menu with mail actions, threads and the spaces", async ({
  page,
}) => {
  await openTab(page, "updates");
  const menu = await openMenu(page);
  await expect(menu.getByRole("combobox")).toHaveAttribute(
    "placeholder",
    "Jump to a conversation or run a command"
  );
  for (const label of [
    "Compose",
    "Keyboard shortcuts",
    "Go to inbox",
    "Go to Slack",
    "Go to Calendar",
    "Go to Email",
    "Settings",
    "Toggle theme",
  ]) {
    await expect(option(menu, label)).toHaveCount(1);
  }
  await menu.getByRole("combobox").fill("Draft settings");
  await expect(option(menu, "Draft settings")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(menu).toHaveCount(0);
});

test("mail: the menu acts on the focused thread and opens a searched one", async ({
  page,
}) => {
  await openTab(page, "updates");
  const menu = commandMenu(page);
  await expect(async () => {
    if (await menu.isVisible()) {
      await page.keyboard.press("Escape");
    }
    await page.keyboard.press("j");
    await openMenu(page);
    await expect(option(menu, "Mark done")).toBeVisible({
      timeout: HYDRATED_MS,
    });
  }).toPass();
  await menu.getByRole("combobox").fill("Packaging");
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(THREAD_URL);
  await expect(page.locator("[data-subject]")).toContainText(
    "Q&A: Pricing <> Packaging"
  );
});

test("mail: Escape closes the menu and keys work again", async ({ page }) => {
  await openTab(page, "other");
  const menu = await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await page.keyboard.press("j");
  await expect(page.locator("[data-thread]").first()).toHaveAttribute(
    "data-cursor",
    ""
  );
});

test("mail: Go to Calendar switches space from the menu", async ({ page }) => {
  await openTab(page, "updates");
  await expect(threadRow(page, "Linear weekly digest")).toBeVisible();
  const menu = await openMenu(page);
  await menu.getByRole("combobox").fill("go to calendar");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(CALENDAR_URL);
  await expect(menu).toHaveCount(0);
});

test("chat: ⌘K opens the menu and jumps to a conversation", async ({
  page,
}) => {
  await openDevChat(page);
  const menu = await openMenu(page);
  await expect(menu.getByRole("combobox")).toHaveAttribute(
    "placeholder",
    "Jump to a conversation or run a command"
  );
  await expect(option(menu, "New message")).toBeVisible();
  await menu.getByRole("combobox").fill("eng");
  await expect(option(menu, "eng")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(CONVERSATION_URL);
});

test("chat: the menu searches messages for the typed query", async ({
  page,
}) => {
  await openDevChat(page);
  const menu = await openMenu(page);
  await menu.getByRole("combobox").fill("pricing");
  await option(menu, SEARCH_ROW).click();
  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(SEARCH_URL);
  await expect(page).toHaveURL(QUERY_URL);
});

test("chat: the results stay at the top while typing", async ({ page }) => {
  await openDevChat(page);
  const menu = await openMenu(page);
  const box = menu.getByRole("combobox");
  const list = menu.locator("[cmdk-list]");
  const scrollTop = () => list.evaluate((element) => element.scrollTop);
  await box.pressSequentially("e");
  await expect(list.locator("[cmdk-item]").nth(12)).toBeAttached();
  await list.hover();
  await page.mouse.wheel(0, 300);
  await expect.poll(scrollTop).toBeGreaterThan(0);
  await box.pressSequentially("qzx");
  await expect(option(menu, 'Search messages for "eqzx"')).toHaveAttribute(
    "aria-selected",
    "true"
  );
  for (const _ of "qzx") {
    await box.press("Backspace");
  }
  await expect(box).toHaveValue("e");
  await expect(list.locator("[cmdk-item]").first()).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect.poll(scrollTop).toBe(0);
});

test("chat: ⌘K works while typing in the composer", async ({ page }) => {
  await openDevChat(page);
  await page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: DESIGN_CHANNEL })
    .click();
  await page.locator("[contenteditable=true]").last().click();
  const menu = await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("calendar: ⌘K opens the menu with calendar commands", async ({ page }) => {
  await page.goto("/dev/calendar");
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  const menu = await openMenu(page);
  for (const label of [
    "New event",
    "Go to today",
    "Day view",
    "Week view",
    "Month view",
    "Keyboard shortcuts",
    "Go to Slack",
  ]) {
    await expect(option(menu, label)).toHaveCount(1);
  }
  await menu.getByRole("combobox").fill("month");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(MONTH_URL);
  await expect(menu).toHaveCount(0);
});

test("theme: Select theme lists, previews and applies themes, Escape goes back", async ({
  page,
}) => {
  await openDevChat(page);
  const root = page.locator("html");
  const before = await root.getAttribute("data-theme");
  const menu = await openMenu(page);
  await menu.getByRole("combobox").fill("select theme");
  await page.keyboard.press("Enter");
  const themes = menu.getByRole("combobox", { name: "Search themes" });
  await expect(themes).toBeFocused();
  await expect(option(menu, "Dracula")).toBeVisible();
  await expect(option(menu, "GitHub Dark")).toBeVisible();
  await themes.fill("drac");
  await expect(menu.getByRole("option")).toHaveCount(1);
  await expect(root).toHaveAttribute("data-theme", "dracula");
  await page.keyboard.press("Escape");
  await expect.poll(() => root.getAttribute("data-theme")).toBe(before);
  const search = menu.getByRole("combobox", { name: "Search commands" });
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("select theme");
  await page.keyboard.press("Enter");
  await themes.fill("gruvbox dark");
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(root).toHaveAttribute("data-theme", "gruvbox-dark");
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(
    "gruvbox-dark"
  );
});
