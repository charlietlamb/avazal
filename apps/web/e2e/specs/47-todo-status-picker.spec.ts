import { expect, test } from "@playwright/test";

const PANE = '[data-design="todo-pane-fields"]';
const STATUS = `${PANE} [data-cell="Rec003:Status"]`;
const MENU = '[role="menu"]';

for (const theme of ["light", "dark"]) {
  test(`status picker keyboard, selection, clear and focus in ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);
    await page.goto(
      "/dev/todo-sheet?board=status-picker&item=F0TODOSHEET:Rec003"
    );
    const trigger = page.locator(STATUS);
    await expect(trigger).toBeVisible();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const options = page.getByRole("menuitemcheckbox");
    await expect(options).toHaveText([
      "Backlog",
      "Todo",
      "In progress",
      "Done",
      "Canceled",
    ]);
    await expect(page.getByRole("menuitem", { name: "Clear" })).toHaveCount(0);
    const icons = await options.evaluateAll((nodes) =>
      nodes.map((node) => node.querySelector("svg")?.innerHTML)
    );
    expect(new Set(icons).size).toBe(5);
    await page.keyboard.press("Home");
    await expect(options.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(2)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(MENU)).toHaveCount(0);
    await expect(trigger).toContainText("In progress");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(options.nth(2)).toHaveAttribute("aria-checked", "true");
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`status-picker-${theme}.png`),
    });
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(trigger).toContainText("In progress");
    await page.keyboard.press("Enter");
    await page.keyboard.press("End");
    await expect(page.getByRole("menuitem", { name: "Clear" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(MENU)).toHaveCount(0);
    await expect(trigger).toHaveText("Status");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.locator('[role="menuitemcheckbox"][aria-checked="true"]')
    ).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Clear" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });
}
