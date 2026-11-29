import { expect, test } from "@playwright/test";
import { expectHydrated } from "../hydration";
import { signInWithTestOrg } from "../support";

for (const theme of ["light", "dark"]) {
  test(`assignee offers one self choice with count and toggles it in ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await signInWithTestOrg(page);
    await page.goto("/dev/todo-sheet");
    await expect(
      page.locator('[data-design="todo-row"]').first()
    ).toBeVisible();
    const filter = page.getByRole("button", { name: "Filter", exact: true });
    await expectHydrated(filter);
    await expect(filter).toHaveAttribute("aria-expanded", "false");
    await filter.click();
    await expect(page.getByRole("textbox", { name: "Filter…" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Assignee", exact: true }).hover();
    const self = page.getByRole("menuitemcheckbox", {
      name: "Charlie Lamb (me) 10",
      exact: true,
    });
    await expect(self).toBeVisible();
    await expect(
      page.getByRole("menuitemcheckbox", {
        name: "Charlie Lamb 10",
        exact: true,
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole("menuitemcheckbox", { name: "me", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("menuitem", { name: "is empty", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("menuitem", { name: "is not empty", exact: true })
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`assignee-${theme}.png`),
      animations: "disabled",
    });
    await self.click();
    await expect(self).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("group", { name: "Assignee is me", exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Assignee values, me", exact: true })
      .click();
    const selected = page
      .getByRole("menu", { name: "Assignee values, me", exact: true })
      .getByRole("menuitemcheckbox", {
        name: "Charlie Lamb (me) 10",
        exact: true,
      });
    await expect(selected).toHaveAttribute("aria-checked", "true");
    await selected.click();
    await expect(
      page.getByRole("button", { name: "Assignee values, none", exact: true })
    ).toBeVisible();
  });
}
