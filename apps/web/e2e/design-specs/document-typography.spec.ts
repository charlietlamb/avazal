import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";
import { viewRendered, viewSource } from "../document-modes";

function blocks(page: Page) {
  return page.locator(".document-prose").evaluate((root) => {
    const top = root.getBoundingClientRect().top;
    return Array.from(
      root.querySelectorAll("h1,h2,h3,li,blockquote,pre,table,hr")
    ).map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        tag: el.tagName,
        top: Math.round(rect.top - top),
        height: Math.round(rect.height),
        width: Math.round(rect.width),
      };
    });
  });
}

async function expectCodeGutters(page: Page) {
  const codeBlocks = page.locator(".document-prose [data-code-block]");
  await expect(
    codeBlocks.getByRole("button", { name: "Copy code" })
  ).toHaveCount(2);
  for (const block of await codeBlocks.all()) {
    const { left, right, overlapsCopy } = await block.evaluate((element) => {
      const frame = element.getBoundingClientRect();
      const pre = element.querySelector("pre");
      const code = pre?.querySelector("code");
      const button = element.querySelector("button");
      if (!(pre && code && button)) {
        throw new Error("Expected a code block with a copy button");
      }
      const content = pre.getBoundingClientRect();
      const style = getComputedStyle(pre);
      const copy = button.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(code);
      return {
        left: content.left - frame.left + Number.parseFloat(style.paddingLeft),
        right:
          frame.right - content.right + Number.parseFloat(style.paddingRight),
        overlapsCopy: Array.from(range.getClientRects()).some(
          (line) =>
            line.right > copy.left &&
            line.left < copy.right &&
            line.top < copy.bottom &&
            line.bottom > copy.top
        ),
      };
    });
    expect(left).toBeGreaterThan(0);
    expect(right).toBe(left);
    expect(overlapsCopy).toBe(false);
  }
}

for (const theme of ["light", "dark"]) {
  for (const width of [1440, 375]) {
    test(`document blocks preserve geometry in ${theme} at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await page.goto("/dev/canvas-outline?sample=typography");
      await expect(
        page.getByRole("textbox", { name: "Document editor" })
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByRole("heading", { name: "Northwind launch guide" })
      ).toBeVisible();
      await expect(page.locator(".document-prose table")).toHaveCount(1);
      await expectCodeGutters(page);
      const edited = await blocks(page);
      await page.screenshot({
        path: `../../.audit/files-sync/screenshots/typography-${theme}-${width}-edit.png`,
        fullPage: true,
      });
      await page.goto("/dev/canvas-outline?sample=typography&reader=true");
      await expect(
        page.getByRole("heading", { name: "Northwind launch guide" })
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByRole("textbox", { name: "Document editor" })
      ).toHaveCount(0);
      await expect(page.locator(".document-prose table")).toHaveCount(1);
      await expectCodeGutters(page);
      expect(await blocks(page)).toEqual(edited);
      await page.screenshot({
        path: `../../.audit/files-sync/screenshots/typography-${theme}-${width}-read.png`,
        fullPage: true,
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(width);
    });
  }
}

test("Files and canvas share text metrics and checklist edits survive mode changes", async ({
  page,
}) => {
  await page.goto("/dev/canvas-outline?sample=typography");
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await expect(editor).toBeVisible({ timeout: 20_000 });
  const metrics = () =>
    page.locator(".document-prose").evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.fontSize, style.lineHeight, style.fontFamily];
    });
  const canvas = await metrics();
  await editor.getByRole("checkbox").first().uncheck();
  await viewSource(page);
  await expect(
    page.getByRole("textbox", { name: "Markdown document" })
  ).toContainText("- [ ] Confirm the launch owner");
  await viewRendered(page);
  await expect(editor.getByRole("checkbox").first()).not.toBeChecked();
  await page.goto("/dev/canvas-outline?sample=typography&file=true");
  await expect(editor).toBeVisible({ timeout: 20_000 });
  expect(await metrics()).toEqual(canvas);
});
