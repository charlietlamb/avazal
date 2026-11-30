import { expect, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const ALL_ITEMS = /All items/;

for (const theme of ["light", "dark"]) {
  test(`right-click shares row actions and preserves editing in ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await page.goto("/dev/todo-sheet");
    const row = page.locator('[data-design="todo-row"][data-row="Rec005"]');
    const title = row.getByRole("button", { name: "Contracts", exact: true });
    await expectHydrated(title);
    const dismiss = page.getByRole("button", { name: "Dismiss", exact: true });
    if (await dismiss.isVisible()) {
      await dismiss.click();
    }
    await row.hover();
    const actions = row.getByRole("button", { name: "Item actions" });
    await actions.click();
    const menu = page.locator('[data-design="todo-menu"]');
    await expect(menu).toBeVisible();
    const labels = await menu.getByRole("menuitem").allTextContents();
    await page.keyboard.press("Escape");
    await expect(actions).toBeFocused();
    const box = await title.boundingBox();
    expect(box).not.toBeNull();
    const x = (box?.x ?? 0) + 70;
    const y = (box?.y ?? 0) + 12;
    await page.mouse.click(x, y, { button: "right" });
    await expect(menu).toBeVisible();
    await expect(page.getByRole("menu")).toHaveCount(1);
    await expect(menu.getByRole("menuitem")).toHaveText(labels);
    await expect
      .poll(async () => {
        const bounds = await menu.boundingBox();
        return Math.max(
          Math.abs((bounds?.x ?? 0) - x),
          Math.abs((bounds?.y ?? 0) - y)
        );
      })
      .toBeLessThanOrEqual(5);
    await page.screenshot({
      path: info.outputPath(`row-context-${theme}.png`),
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(title).toBeFocused();
    await page
      .locator('[data-design="todo-row"]')
      .first()
      .locator("button[data-cell]")
      .first()
      .click();
    await expect(
      page.getByRole("complementary", { name: "Item details" })
    ).toBeVisible();
    await row
      .locator('[data-design="todo-assignee"]')
      .click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Open item" }).click();
    const pane = page.getByRole("complementary", { name: "Item details" });
    await expect(
      pane.getByRole("button", { name: "Contracts", exact: true })
    ).toBeVisible();
    await title.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Mark complete" }).click();
    await expect(row).toHaveAttribute("data-done", "");
    await expect(
      page.locator('[data-design="todo-row"][data-done]')
    ).toHaveCount(1);
    await title.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Rename" }).click();
    const editor = row.getByRole("textbox", { name: "Rename item" });
    await expect(editor).toBeFocused();
    await editor.click({ button: "right" });
    await expect(menu).toHaveCount(0);
    await expect(editor).toBeFocused();
    await editor.fill("Contracts review");
    await page.keyboard.press("Enter");
    await expect(
      row.getByRole("button", { name: "Contracts review", exact: true })
    ).toBeVisible();
  });
}

test("right-click retains read-only capability guards", async ({ page }) => {
  await page.goto("/dev/todo-sheet?board=33-editing-read-only-list");
  const title = page.getByRole("button", { name: "Contracts", exact: true });
  await expectHydrated(title);
  await title.click({ button: "right" });
  const menu = page.locator('[data-design="todo-menu"]');
  await expect(menu.getByRole("menuitem", { name: "Open item" })).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Copy Slack link" })
  ).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Rename" })).toHaveCount(0);
  await expect(
    menu.getByRole("menuitem", { name: "Mark complete" })
  ).toHaveCount(0);
  await page.getByRole("tab", { name: ALL_ITEMS }).click();
  await expect(menu).toHaveCount(0);
});
