import { expect, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const PRIMARY = /bg-primary/;
const KEYCAP = /bg-brand-key/;

for (const theme of ["light", "dark"]) {
  test(`New item is primary with a visible N keycap in ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await page.goto("/dev/todo-sheet");
    const action = page.locator('[data-design="todo-new-item"]');
    await expectHydrated(action);
    await expect(action).toHaveAccessibleName("New item");
    await expect(action).toHaveAttribute("aria-keyshortcuts", "N");
    await expect(action).toHaveClass(PRIMARY);
    await expect(action.locator("kbd")).toBeVisible();
    await expect(action.locator("kbd")).toHaveText("N");
    await expect(action.locator("kbd")).toHaveClass(KEYCAP);
    await expect(action.locator("kbd")).toHaveAttribute("aria-hidden", "true");
    await page.screenshot({
      path: info.outputPath(`todo-primary-${theme}.png`),
      animations: "disabled",
    });
    const dialog = page.getByRole("dialog", { name: "New item", exact: true });
    await action.click();
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("textbox", { name: "Item title" })
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.locator("body").click({ position: { x: 1, y: 1 } });
    await page.keyboard.press("n");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("textbox", { name: "Item title" })
    ).toBeFocused();
  });
}
