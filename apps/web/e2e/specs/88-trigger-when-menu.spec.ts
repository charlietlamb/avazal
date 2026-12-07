import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { clearTriggers } from "../trigger-seed";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");
const PROMPT =
  "If it's a bug, find the cause and DM me. If a PR merged, post a two-line changelog entry to #shipped.";

const PAPER_FONT = /^"Inter Variable"/;

const composer = (page: Page) =>
  page.locator('[data-design="trigger-composer"]');
const chip = (page: Page) =>
  composer(page).locator('[data-design="when-chip"]');
const menus = (page: Page) => page.getByRole("menu");
const item = (page: Page, name: string) =>
  page.getByRole("menuitem", { name: new RegExp(`^${name}`) });
const check = (page: Page, name: string) =>
  page.getByRole("menuitemcheckbox", { name, exact: true });

const box = async (locator: Locator) => {
  const found = await locator.boundingBox();
  expect(found).not.toBeNull();
  return found ?? { x: 0, y: 0, width: 0, height: 0 };
};

const expectAligned = async (opener: Locator, menu: Locator) => {
  const row = await box(opener);
  const first = await box(menu.locator('[role^="menuitem"]').first());
  expect(Math.abs(first.y - row.y)).toBeLessThanOrEqual(1);
};

const expectOneLineRows = async (menu: Locator) => {
  for (const row of await menu.locator('[role^="menuitem"]').all()) {
    expect((await box(row)).height).toBe(30);
    const label = row.locator("span").first();
    expect(
      await label.evaluate((node) => node.scrollWidth <= node.clientWidth)
    ).toBe(true);
  }
};

const PAPER_SURFACE = { "border-radius": "10px", padding: "4px" };
const PAPER_ROW = {
  "border-radius": "8px",
  "column-gap": "9px",
  "font-size": "13px",
  "line-height": "18px",
  "padding-left": "8px",
  "padding-right": "8px",
};

const expectCss = async (
  locator: Locator,
  styles: Readonly<Record<string, string>>
) => {
  for (const [name, value] of Object.entries(styles)) {
    await expect(locator).toHaveCSS(name, value);
  }
};

const expectPaperMenu = async (menu: Locator) => {
  await expectCss(menu, PAPER_SURFACE);
  await expectCss(menu.locator('[role^="menuitem"]').first(), PAPER_ROW);
};

const closeMenus = async (page: Page) => {
  while ((await menus(page).count()) > 0) {
    await page.keyboard.press("Escape");
  }
};

const pick = async (page: Page, path: readonly string[], events: string[]) => {
  await chip(page).click();
  for (const label of path) {
    await item(page, label).click();
  }
  for (const event of events) {
    await check(page, event).click();
  }
};

const usePaperFont = async (page: Page) => {
  await page.evaluate(() => document.fonts.load('13px "Inter Variable"'));
  await page.addStyleTag({
    content: ':root{--font-system:"Inter Variable",sans-serif}',
  });
  await expect(chip(page)).toHaveCSS("font-family", PAPER_FONT);
};

const shoot = (page: Page, name: string) =>
  page.screenshot({
    path: join(BOARD_SHOTS, name),
    clip: { x: 0, y: 0, width: 1280, height: 720 },
  });

test.beforeEach(async ({ page }) => {
  await page.goto("/w/settings/triggers");
  await ensureFakeKey(page);
  await clearTriggers(page);
});

for (const theme of ["light", "dark"] as const) {
  test(`the When menus match the Slack + GitHub boards · ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/w/settings/triggers");
    await usePaperFont(page);
    const input = composer(page).getByLabel("Describe a trigger");
    await input.click();
    await input.pressSequentially(PROMPT);

    await expect(chip(page)).toHaveText("Add a trigger");
    expect((await box(chip(page))).height).toBe(24);
    await shoot(page, `p-B-2-A-none-${theme}.png`);

    await pick(page, ["Slack", "Messages"], ["New message", "Thread reply"]);
    const [root, slack, messages] = await menus(page).all();
    expect((await box(root)).width).toBe(240);
    expect((await box(slack)).width).toBe(256);
    expect((await box(messages)).width).toBe(232);
    await expectAligned(item(page, "Slack"), slack);
    await expectAligned(item(page, "Messages"), messages);
    for (const menu of [root, slack, messages]) {
      await expectOneLineRows(menu);
      await expectPaperMenu(menu);
    }
    await expect(item(page, "Messages").locator("span").last()).toHaveCSS(
      "font-size",
      "12px"
    );
    await expect(item(page, "Messages")).toContainText("New, replies");
    await shoot(page, `p-B-2-C-slack-messages-${theme}.png`);
    await closeMenus(page);
    await expect(chip(page)).toHaveText("New, replies");

    await pick(page, ["GitHub", "Pull requests"], ["Opened", "Merged"]);
    const [, github, pulls] = await menus(page).all();
    expect((await box(github)).width).toBe(256);
    expect((await box(pulls)).width).toBe(232);
    await expectAligned(item(page, "GitHub"), github);
    await expectAligned(item(page, "Pull requests"), pulls);
    for (const menu of [github, pulls]) {
      await expectOneLineRows(menu);
      await expectPaperMenu(menu);
    }
    const pullsHint = item(page, "Pull requests").locator("span").last();
    await expect(pullsHint).toHaveText("Opened, merged");
    expect(
      await pullsHint.evaluate((node) => node.scrollWidth <= node.clientWidth)
    ).toBe(true);
    await expect(chip(page)).toHaveText("2 triggers");
    await shoot(page, `p-B-2-B-github-pulls-${theme}.png`);
    await closeMenus(page);
    await shoot(page, `p-B-2-A-two-${theme}.png`);

    await pick(page, ["GitHub", "Issues"], ["Any issue activity"]);
    await expect(check(page, "Any issue activity")).toBeChecked();
    await expect(check(page, "Opened")).not.toBeChecked();
    await expect(item(page, "Issues")).toContainText("Any");
    await shoot(page, `p-B-2-G-github-issues-${theme}.png`);
    await closeMenus(page);

    await pick(page, ["GitHub"], ["Include bots"]);
    await expect(check(page, "Include bots")).toBeChecked();
    await expectOneLineRows(menus(page).nth(1));
    await shoot(page, `p-B-2-H-github-bots-${theme}.png`);
    await check(page, "Include bots").click();
    await expect(check(page, "Include bots")).not.toBeChecked();
    await check(page, "Include bots").click();
    await closeMenus(page);
    await pick(page, ["GitHub"], []);
    await expect(check(page, "Include bots")).toBeChecked();
    await closeMenus(page);

    await chip(page).hover();
    await expect(chip(page)).toHaveCSS("border-radius", "6px");
    await pick(page, ["Slack", "People"], []);
    await expect(page.locator('[data-design="pick-options"]')).toHaveCSS(
      "max-height",
      "300px"
    );
    await shoot(page, `p-B-2-people-${theme}.png`);
    await closeMenus(page);
  });
}
