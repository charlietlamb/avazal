import { expect } from "@playwright/test";
import { test } from "../design-test";
import { expectHydrated } from "../hydration";

for (const theme of ["light", "dark"] as const) {
  test(`Full emoji picker categories, custom images and insertion · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
    const editor = page.locator('[contenteditable="true"]').first();
    await expect(editor).toBeVisible();
    await expectHydrated(editor);
    await editor.fill("Before after");
    await editor.press("Home");
    await editor.press("ArrowRight");
    await page.getByRole("button", { name: "Emoji", exact: true }).click();
    const categories = page.getByRole("tablist", { name: "Emoji categories" });
    await expect(categories).toBeVisible();
    await expect(categories.getByRole("tab")).toHaveCount(10);
    const results = page.getByRole("group", { name: "Emoji results" });
    await expect(results).toBeVisible();
    await expect
      .poll(() =>
        results.evaluate((element) => ({
          width: element.getBoundingClientRect().width,
          height: element.getBoundingClientRect().height,
        }))
      )
      .toEqual({ width: 361, height: 309 });
    await page.getByRole("tab", { name: "Custom", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "Search emoji" })
    ).toHaveCount(0);
    const image = results
      .getByRole("button", { name: ":brindle:", exact: true })
      .locator("img");
    await expect(image).toBeVisible();
    await expect
      .poll(() =>
        image.evaluate(
          (element) =>
            element instanceof HTMLImageElement && element.naturalWidth > 0
        )
      )
      .toBe(true);
    await page.screenshot({ path: info.outputPath(`custom-${theme}.png`) });
    await results
      .getByRole("button", { name: ":brindle:", exact: true })
      .click();
    await expect(
      editor.locator('[data-token="Emoji"][data-value="autumn"]')
    ).toHaveCount(1);
    expect(
      await editor.evaluate((element) => element.firstChild?.textContent)
    ).toBe("B");
    await expect(editor).toBeFocused();
    await page.getByRole("button", { name: "Emoji", exact: true }).click();
    const search = page.getByRole("textbox", { name: "Search emoji" });
    await search.fill("nonexistent_emoji_12345");
    await expect(results.getByText("No results")).toBeVisible();
    await search.fill("rocket");
    await search.press("ArrowDown");
    await expect(results.getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      editor.locator('[data-token="Emoji"][data-value="rocket"]')
    ).toHaveCount(1);
    await expect(editor).toHaveText("B🚀efore after");
    await page.getByRole("button", { name: "Emoji", exact: true }).click();
    await page.getByRole("tab", { name: "Flags", exact: true }).click();
    expect(await results.getByRole("button").count()).toBeLessThan(400);
    await results.getByRole("button").first().focus();
    await page.keyboard.press("End");
    await expect(results.getByRole("button").last()).toBeFocused();
    expect(
      await results.evaluate((element) => element.scrollTop)
    ).toBeGreaterThan(0);
    await page.getByRole("tab", { name: "Food & drink", exact: true }).click();
    await expect(
      page.getByRole("tab", { name: "Food & drink", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      results.getByRole("button", { name: ":grapes:", exact: true })
    ).toBeVisible();
    await results.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(
      page.getByRole("tab", { name: "Custom", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await page.screenshot({ path: info.outputPath(`picker-${theme}.png`) });
    await page.keyboard.press("Escape");
    await expect(categories).toBeHidden();
  });
}
