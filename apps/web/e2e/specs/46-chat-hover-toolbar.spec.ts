import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";

const ROW = "Northwind signed page is live";
const BAR_HEIGHT = 36;
const SLOT = 28;
const GLYPH = 16;
const ACTIONS_WITHOUT_PROVIDER = 5;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const tooltip = (page: Page, label: string, key: string) =>
  page
    .locator("div")
    .filter({ hasText: label, has: page.locator("kbd", { hasText: key }) })
    .last();

const hoveredBar = async (page: Page) => {
  await openChat(page);
  await sidebarLink(page, "design").click();
  const row = message(page, ROW);
  await row.hover();
  const bar = row.locator("[data-hover-bar]");
  await expect(bar).toBeVisible();
  return { bar, row };
};

test("the hover bar is icons with no text", async ({ page }) => {
  const { bar } = await hoveredBar(page);
  await expect(bar).toHaveText("");
  const box = await bar.boundingBox();
  expect(box?.height).toBe(BAR_HEIGHT);
  const reply = bar.getByRole("link", { name: "Reply to thread" });
  const slot = await reply.boundingBox();
  expect(slot?.width).toBe(SLOT);
  expect(slot?.height).toBe(SLOT);
  const glyph = await reply.locator("svg").boundingBox();
  expect(glyph?.width).toBe(GLYPH);
  await expect(bar.locator("button, a")).toHaveCount(ACTIONS_WITHOUT_PROVIDER);
});

test("each action names itself and its key in a tooltip", async ({ page }) => {
  const { bar } = await hoveredBar(page);
  await bar.getByRole("link", { name: "Reply to thread" }).hover();
  await expect(tooltip(page, "Reply to thread", "T")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("tooltip.png") });
  await bar.getByRole("button", { name: "Forward message" }).hover();
  await expect(tooltip(page, "Forward message", "F")).toBeVisible();
});

test("A saves and unsaves the hovered message", async ({ page }) => {
  const { bar } = await hoveredBar(page);
  await page.keyboard.press("a");
  await expect(
    bar.getByRole("button", { name: "Remove from Later" })
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("a");
  await expect(
    bar.getByRole("button", { name: "Save for later" })
  ).toHaveAttribute("aria-pressed", "false");
});

test("R opens the emoji picker on the hovered message", async ({ page }) => {
  await hoveredBar(page);
  await page.keyboard.press("r");
  await expect(
    page.getByRole("textbox", { name: "Search emoji" })
  ).toBeVisible();
});

test("F forwards the hovered message", async ({ page }) => {
  await hoveredBar(page);
  await page.keyboard.press("f");
  await expect(
    page.getByRole("dialog", { name: "Forward message" })
  ).toBeVisible();
});
