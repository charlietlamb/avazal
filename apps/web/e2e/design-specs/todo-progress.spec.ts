import { TODO_PROGRESS_FIELD } from "@avazal/schema/tasks/todo-progress";
import { expect, type Page, test } from "@playwright/test";

const FIXTURE = "/dev/todo-sheet";
const PICKER = '[data-design="todo-progress-picker"]';
const BOARD_PROGRESS = '[data-design="board-progress"]';
const ARCHIVED_TAB = /^Archived/;
const EDITABLE_ITEM = "Rec005";

const row = (page: Page, id: string) => page.locator(`[data-row="${id}"]`);
const show = async (page: Page, board: string, item?: string) => {
  await page.goto(
    `${FIXTURE}?board=${board}${item ? `&item=F0TODOSHEET:${item}` : ""}`
  );
  await expect(row(page, "Rec001")).toBeVisible({ timeout: 30_000 });
};
const check = (page: Page, id: string, done = false) =>
  row(page, id).getByRole("button", {
    name: done ? "Mark not done" : "Mark done",
    exact: true,
  });

for (const theme of ["light", "dark"]) {
  test(`checkbox Todo status in ${theme}`, async ({ page }, info) => {
    const updates: unknown[] = [];
    await page.exposeFunction("recordTodoUpdate", (update: unknown) =>
      updates.push(update)
    );
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
      window.addEventListener("todo-sheet:saved", (event) => {
        if (event instanceof CustomEvent) {
          Reflect.get(window, "recordTodoUpdate")(event.detail);
        }
      });
    }, theme);

    await show(page, "progress-list", EDITABLE_ITEM);
    await expect(page.locator("html")).toContainClass(theme);
    const trigger = page.locator(PICKER);
    await expect(trigger).toHaveAccessibleName("Status: Open");
    await expect(check(page, "Rec001")).toHaveAccessibleDescription(
      "In progress"
    );
    await expect(check(page, "Rec002")).toHaveAccessibleDescription("Blocked");
    await expect(check(page, "Rec004", true)).toHaveAccessibleDescription(
      "Completed"
    );
    const initialHeight = (await row(page, EDITABLE_ITEM).boundingBox())
      ?.height;
    await trigger.focus();
    await page.keyboard.press("Enter");
    const options = page.getByRole("menuitemcheckbox");
    await expect(options).toHaveText(["Open", "In progress", "Blocked"]);
    await expect(options.first()).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(trigger).toHaveAccessibleName("Status: In progress");
    await expect(trigger).toBeFocused();
    await expect(check(page, EDITABLE_ITEM)).toHaveAccessibleDescription(
      "In progress"
    );
    await expect
      .poll(() => updates.at(-1))
      .toEqual({
        fieldId: TODO_PROGRESS_FIELD,
        value: { _tag: "Choices", ids: ["in_progress"] },
      });

    await trigger.press("Enter");
    await options.nth(2).click();
    await expect(trigger).toHaveAccessibleName("Status: Blocked");
    await expect(check(page, EDITABLE_ITEM)).toHaveAccessibleDescription(
      "Blocked"
    );
    expect((await row(page, EDITABLE_ITEM).boundingBox())?.height).toBe(
      initialHeight
    );
    await expect
      .poll(() => updates.at(-1))
      .toEqual({
        fieldId: TODO_PROGRESS_FIELD,
        value: { _tag: "Choices", ids: ["blocked"] },
      });
    await trigger.press("Enter");
    await expect(options.nth(2)).toHaveAttribute("aria-checked", "true");
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`todo-progress-list-${theme}.png`),
    });
    await options.first().click();
    await expect(trigger).toHaveAccessibleName("Status: Open");
    await expect(check(page, EDITABLE_ITEM)).toHaveAccessibleDescription(
      "Open"
    );
    await expect
      .poll(() => updates.at(-1))
      .toEqual({
        fieldId: TODO_PROGRESS_FIELD,
        value: { _tag: "Empty" },
      });

    await check(page, EDITABLE_ITEM).click();
    await expect(trigger).toHaveCount(0);
    await expect(check(page, EDITABLE_ITEM, true)).toHaveAccessibleDescription(
      "Completed"
    );
    await expect
      .poll(() => updates.at(-1))
      .toEqual({
        fieldId: "Done",
        value: { _tag: "Checkbox", checked: true },
      });
  });

  test(`board shows active progress only in ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await show(page, "progress-board");
    await expect(page.locator("html")).toContainClass(theme);
    await expect(row(page, "Rec001").locator(BOARD_PROGRESS)).toHaveText(
      "In progress"
    );
    await expect(row(page, "Rec002").locator(BOARD_PROGRESS)).toHaveText(
      "Blocked"
    );
    await expect(row(page, "Rec004")).toHaveAttribute("data-done", "");
    await expect(row(page, "Rec004").locator(BOARD_PROGRESS)).toHaveCount(0);
    await expect(row(page, EDITABLE_ITEM).locator(BOARD_PROGRESS)).toHaveCount(
      0
    );
    await expect(row(page, "Rec006")).toHaveCount(0);
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`todo-progress-board-${theme}.png`),
    });
  });
}

test("checked, archived and read-only Todos do not offer the picker", async ({
  page,
}) => {
  await show(page, "progress-list", "Rec004");
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane).toContainText("Billing retry email copy");
  await expect(pane.locator(PICKER)).toHaveCount(0);
  await page.getByRole("tab", { name: ARCHIVED_TAB }).click();
  await expect(check(page, "Rec006")).toHaveAccessibleDescription("Open");
  await row(page, "Rec006").locator('[data-cell="Rec006:Title"]').click();
  await expect(pane).toContainText("weird next reset dates");
  await expect(pane.locator(PICKER)).toHaveCount(0);

  await show(page, "progress-read-only", "Rec002");
  await expect(pane).toContainText("issue method should be clear");
  await expect(pane.locator(PICKER)).toHaveCount(0);
  await expect(check(page, "Rec002")).toHaveAccessibleDescription("Blocked");
  await expect(check(page, "Rec002")).toBeDisabled();
});
