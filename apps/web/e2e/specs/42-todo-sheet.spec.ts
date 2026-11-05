import { expect, type Page, test } from "@playwright/test";

const CREDIT_NOTES = /Credit notes/;
const OWEN = /Owen/;
const COMPLETED_13 = /Completed 13/;
const PRIORITY_S_IS_HIGH = /Priority\s*is High/;
const MORE_COLUMNS = /more columns/;
const PRIORITY_HIDDEN = /Priority.*Hidden/;
const SHEET = "/dev/todo-sheet";
const ROW = '[data-design="todo-row"]';
const TOAST_MS = 6000;

const open = async (page: Page, board = "t1", item?: string) => {
  await page.goto(
    `${SHEET}?board=${board}${item === undefined ? "" : `&item=F0TODOSHEET:${item}`}`
  );
  await expect(
    page.locator(ROW).first().getByRole("button").nth(1)
  ).toBeVisible({ timeout: 60_000 });
};

const row = (page: Page, title: string | RegExp) =>
  page.locator(ROW).filter({ hasText: title });

const pane = (page: Page) =>
  page.getByRole("complementary", { name: "Item details" });

const count = (page: Page) =>
  page.locator('[data-design="todo-toolbar"] > span.tabular-nums');

test.describe("todo sheet", () => {
  test("clicking a title opens the pane and the arrows step through items", async ({
    page,
  }) => {
    await open(page);
    await row(page, "Credit notes don't look right")
      .getByRole("button", { name: CREDIT_NOTES })
      .click();
    await expect(pane(page)).toContainText("Item 3 of 30");
    await expect(pane(page)).toContainText("Credit notes don't look right");
    await pane(page).getByRole("button", { name: "Next item" }).click();
    await expect(pane(page)).toContainText("Item 4 of 30");
    await expect(row(page, "When reissuing an invoice")).toHaveAttribute(
      "data-selected",
      "true"
    );
    await pane(page).getByRole("button", { name: "Close" }).click();
    await expect(pane(page)).toHaveCount(0);
  });

  test("a date cell edits in place and a picker sets priority", async ({
    page,
  }) => {
    await open(page);
    const target = row(page, "Fix push hourly meters");
    await target.locator('[data-design="todo-due"]').click();
    const input = target.locator('[data-design="todo-due"] input');
    await expect(input).toBeFocused();
    await input.fill("Nov 20");
    await input.press("Enter");
    await expect(target.locator('[data-design="todo-due"]')).toHaveText(
      "Nov 20"
    );
    await target.locator('[data-design="todo-priority"]').click();
    await page.getByRole("menuitemcheckbox", { name: "High" }).click();
    await expect(target.locator('[data-design="todo-priority"]')).toHaveText(
      "High"
    );
  });

  test("assignee picker searches people", async ({ page }) => {
    await open(page);
    const target = row(page, "Can we ship a tool");
    await target.locator('[data-design="todo-assignee"]').click();
    await page.getByRole("textbox", { name: "Search people" }).fill("ow");
    await expect(page.getByRole("menuitemcheckbox")).toHaveCount(1);
    await page.getByRole("menuitemcheckbox", { name: OWEN }).click();
    await expect(target.locator('[data-design="todo-assignee"]')).toContainText(
      "Owen"
    );
  });

  test("completing an item holds it in place, Z undoes, then it moves into Completed", async ({
    page,
  }) => {
    await open(page);
    const title = "When reissuing an invoice";
    const indexOf = () =>
      page
        .locator(ROW)
        .allInnerTexts()
        .then((rows) => rows.findIndex((text) => text.includes(title)));
    const before = await indexOf();
    await row(page, title).getByRole("button", { name: "Mark done" }).click();
    await expect(page.getByText("Moved to Completed")).toBeVisible();
    await expect(count(page)).toHaveText("17 open · 13 done");
    expect(await indexOf()).toBe(before);
    await expect(row(page, title)).toHaveAttribute("data-done", "");
    expect(
      await row(page, title).evaluate(
        (node) => getComputedStyle(node).textDecorationLine
      )
    ).toBe("none");
    await page.mouse.move(2, 2);
    await page.keyboard.press("z");
    await expect(count(page)).toHaveText("18 open · 12 done");
    await expect(row(page, title)).not.toHaveAttribute("data-done", "");

    await row(page, title).getByRole("button", { name: "Mark done" }).click();
    await expect(row(page, title)).toHaveCount(0, { timeout: TOAST_MS + 4000 });
    await page.getByRole("button", { name: COMPLETED_13 }).click();
    await expect(row(page, title)).toHaveAttribute("data-done", "");
  });

  test("a done item in the pane reads Completed and its check reopens it", async ({
    page,
  }) => {
    await open(page, "t8", "Rec101");
    await expect(pane(page)).toContainText("Item 20 of 30 · Completed");
    await pane(page).getByRole("button", { name: "Mark not done" }).click();
    await expect(page.getByText("Back in Todo")).toBeVisible();
    await expect(count(page)).toHaveText("19 open · 11 done");
  });

  test("filter, sort and group take the active look and narrow the count", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByRole("menuitem", { name: "Priority" }).hover();
    await page.getByRole("menuitem", { name: "High" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-design="todo-filter-chip"]')).toHaveText(
      PRIORITY_S_IS_HIGH
    );
    await expect(count(page)).toHaveText("5 of 30");
    await expect(
      page.locator('[data-design="todo-tool"]').first()
    ).toHaveAttribute("data-active", "");

    await page.getByRole("button", { name: "Sort" }).click();
    await page
      .getByRole("menu", { name: "Sort" })
      .getByRole("menuitemcheckbox", { name: "Due date" })
      .click();
    await page.keyboard.press("Escape");
    await expect(page.locator(ROW).first()).toContainText("Look into why");

    await page.getByRole("button", { name: "Group" }).click();
    await page
      .getByRole("menu", { name: "Group" })
      .getByRole("menuitemcheckbox", { name: "Assignee" })
      .click();
    await page.keyboard.press("Escape");
    const groups = page.locator('[data-design="todo-group"]');
    await expect(groups.first()).toContainText("Charlie Lamb");
    await expect(groups.last()).toContainText("Completed");
    await expect(page.locator('[data-design="todo-new-row"]')).toHaveCount(0);

    await page.getByRole("button", { name: "Clear" }).click();
    await expect(count(page)).toHaveText("18 open · 12 done");
  });

  test("search narrows rows and its clear button resets", async ({ page }) => {
    await open(page);
    await page.getByRole("textbox", { name: "Search Todo" }).fill("invoice");
    await expect(count(page)).toHaveText("5 of 30");
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(count(page)).toHaveText("18 open · 12 done");
  });

  test("keyboard: N adds an item, Enter renames, Escape cancels", async ({
    page,
  }) => {
    await open(page);
    await page.mouse.move(2, 2);
    await page.keyboard.press("n");
    const draft = page.getByRole("textbox", { name: "New item" });
    await expect(draft).toBeFocused();
    await draft.fill("Write the Q4 credits FAQ");
    await draft.press("Enter");
    await expect(row(page, "Write the Q4 credits FAQ")).toBeVisible();
    await draft.press("Escape");

    const title = row(page, "Fix push hourly meters").getByRole("button", {
      name: "Fix push hourly meters",
    });
    await title.focus();
    await page.keyboard.press("Enter");
    const editor = page.getByRole("textbox", { name: "Rename item" });
    await expect(editor).toBeFocused();
    await editor.fill("Fix push hourly meters before the invoice run");
    await editor.press("Enter");
    await expect(
      row(page, "Fix push hourly meters before the invoice run")
    ).toBeVisible();

    await row(page, "Credit notes")
      .getByRole("button", { name: CREDIT_NOTES })
      .focus();
    await page.keyboard.press("Enter");
    await page.getByRole("textbox", { name: "Rename item" }).fill("changed");
    await page.keyboard.press("Escape");
    await expect(row(page, "Credit notes don't look right")).toBeVisible();
  });

  test("a failed save puts the value back and offers Retry", async ({
    page,
  }) => {
    await open(page);
    const target = row(page, "Add a recommended cache size");
    await target.hover();
    await target.getByRole("button", { name: "Rename" }).click();
    await page
      .getByRole("textbox", { name: "Rename item" })
      .fill("This rename will fail");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Couldn't save Todo")).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(row(page, "Add a recommended cache size")).toBeVisible();
  });

  test("columns that don't fit go to +N, which restores hidden ones", async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("button", { name: "Priority column" }).click();
    await page.getByRole("menuitem", { name: "Hide column" }).click();
    await expect(
      page.locator('[data-design="todo-head-priority"]')
    ).toHaveCount(0);
    await expect(page.locator('[data-design="todo-head-cell"]')).toContainText(
      "Context"
    );
    await page.getByRole("button", { name: MORE_COLUMNS }).click();
    await page.getByRole("menuitemcheckbox", { name: PRIORITY_HIDDEN }).click();
    await expect(
      page.locator('[data-design="todo-head-priority"]')
    ).toHaveCount(1);
  });
});
