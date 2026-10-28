import { expect } from "@playwright/test";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`Slack-sized emoji autocomplete and workspace images · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
    const editor = page.locator('[contenteditable="true"]').first();
    await expect(editor).toBeVisible();
    await expect
      .poll(
        () =>
          editor.evaluate((e) =>
            Object.keys(e).some((k) => k.startsWith("__reactProps"))
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    await page.getByRole("button", { name: "Emoji", exact: true }).click();
    const list = page.getByRole("listbox", { name: "Emoji" });
    await expect(list).toBeVisible();
    await expect(list.getByRole("option")).toHaveCount(25);
    const geometry = await list.evaluate((e) => {
      const panel = e.parentElement;
      const row = e.querySelector('[role="option"]');
      if (!(panel && row)) {
        throw new Error("Missing emoji panel or row");
      }
      return {
        width: panel.getBoundingClientRect().width,
        height: panel.getBoundingClientRect().height,
        rowHeight: row.getBoundingClientRect().height,
        font: getComputedStyle(row).fontSize,
        radius: getComputedStyle(panel).borderRadius,
      };
    });
    expect(geometry).toEqual({
      width: 420,
      height: 220,
      rowHeight: 32,
      font: "15px",
      radius: "6px",
    });
    await expect(
      list.getByText("Enter", { exact: true }).filter({ visible: true })
    ).toHaveCount(1);
    await page.screenshot({ path: info.outputPath(`emoji-${theme}.png`) });
    await editor.press("ArrowUp");
    await expect(list.getByRole("option").last()).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(await list.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
    await editor.press("Escape");
    await expect(list).toBeHidden();
    await editor.press("ControlOrMeta+A");
    await editor.pressSequentially(":aut");
    const custom = list.getByRole("option").filter({ hasText: ":autumn:" });
    await expect(custom).toBeVisible();
    expect(await custom.locator("img").getAttribute("src")).toBeTruthy();
    expect(
      await custom
        .locator("img")
        .evaluate((e) => e.getBoundingClientRect().width)
    ).toBe(22);
    await editor.press("Enter");
    await expect(list).toBeHidden();
    await expect(editor.locator("img")).toHaveCount(1);
    await expect(editor).toBeFocused();
    await editor.press("ControlOrMeta+A");
    await editor.pressSequentially(":ship");
    await expect(
      list.getByRole("option").filter({ hasText: ":shipit:" })
    ).toContainText("🐿️");
    await editor.press("Escape");
    await editor.press("ControlOrMeta+A");
    await editor.press("Backspace");
  });
}
