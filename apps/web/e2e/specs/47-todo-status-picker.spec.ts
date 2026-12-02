import { expect, test } from "@playwright/test";

const PANE = '[data-design="todo-pane-fields"]';
const STATUS = `${PANE} [data-cell="Rec003:Status"]`;
const MENU = '[role="menu"]';
const STATUS_ICON = "[data-todo-status]";
const TITLE_STATUS = '[data-row="Rec003"] [data-design="todo-title"]';
const PANE_STATUS = '[data-design="todo-pane-title"]';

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
    const icons = options.locator(STATUS_ICON);
    await expect(icons).toHaveCount(5);
    for (const [index, status] of [
      "backlog",
      "todo",
      "doing",
      "done",
      "canceled",
    ].entries()) {
      const icon = icons.nth(index);
      await expect(icon).toHaveAttribute("data-todo-status", status);
      await expect(icon).toHaveAttribute("viewBox", "0 0 14 14");
      await expect(icon).toHaveCSS("width", "14px");
      await expect(icon).toHaveCSS("height", "14px");
    }
    await expect(icons.first().locator("circle")).toHaveAttribute(
      "stroke-dasharray",
      "1.4 1.95"
    );
    await expect(icons.nth(2).locator("circle")).toHaveAttribute(
      "stroke-width",
      "1.4"
    );
    await expect(icons.nth(2).locator("path")).toHaveAttribute(
      "d",
      "M7 3.4A3.6 3.6 0 0 1 7 10.6Z"
    );
    await page.keyboard.press("Home");
    await expect(options.first()).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(2)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(MENU)).toHaveCount(0);
    await expect(trigger).toContainText("In progress");
    for (const surface of [
      trigger,
      page.locator(TITLE_STATUS),
      page.locator(PANE_STATUS),
    ]) {
      await expect(surface.locator(STATUS_ICON)).toHaveAttribute(
        "data-todo-status",
        "doing"
      );
    }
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
    await expect(
      page.locator(TITLE_STATUS).locator(STATUS_ICON)
    ).toHaveAttribute("data-todo-status", "todo");
    await expect(
      page.locator(PANE_STATUS).locator(STATUS_ICON)
    ).toHaveAttribute("data-todo-status", "todo");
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
