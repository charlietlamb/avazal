import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

async function selectedText(page: Page, text = "Selected words") {
  await page.goto("/dev/files");
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByRole("textbox", { name: "Markdown document" }).fill("");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await editor.click();
  await page.keyboard.type(text);
  await page.keyboard.press("ControlOrMeta+a");
  return editor;
}

for (const [label, selector] of [
  ["Bold", "strong"],
  ["Italic", "em"],
  ["Inline code", "code"],
  ["Strikethrough", "del"],
] as const) {
  test(`Selection toolbar toggles ${label} without losing selection`, async ({
    page,
  }) => {
    const editor = await selectedText(page);
    const button = page.getByRole("button", { name: label, exact: true });
    await button.click();
    await expect(editor.locator(selector)).toHaveText("Selected words");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.click();
    await expect(editor.locator(selector)).toHaveCount(0);
    await expect(editor).toHaveText("Selected words");
  });
}

for (const level of [1, 2, 3]) {
  test(`Custom style menu converts heading ${level} and back`, async ({
    page,
  }) => {
    const editor = await selectedText(page);
    await page.getByRole("button", { name: "Text style" }).click();
    await expect(page.locator("select")).toHaveCount(0);
    await page
      .getByRole("menuitem", { name: `Heading ${level}`, exact: true })
      .click();
    await expect(editor.locator(`h${level}`)).toHaveText("Selected words");
    await expect(page.getByRole("button", { name: "Text style" })).toHaveText(
      `H${level}`
    );
    await expect(editor).toBeFocused();
    await page.getByRole("button", { name: "Text style" }).click();
    await page.getByRole("menuitem", { name: "Text", exact: true }).click();
    await expect(editor.locator("p")).toHaveText("Selected words");
  });
}

test("Style menu supports keyboard opening, Escape and selection preservation", async ({
  page,
}) => {
  const editor = await selectedText(page);
  await page.keyboard.press("Alt+F10");
  await expect(page.getByRole("button", { name: "Text style" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("button", { name: "Bold", exact: true })
  ).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  await page.keyboard.press("ControlOrMeta+b");
  await expect(editor.locator("strong")).toHaveText("Selected words");
});

test("Link dialog applies to the retained selection", async ({ page }) => {
  const editor = await selectedText(page);
  await page.getByRole("button", { name: "Add link", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Link address" })
    .fill("https://example.com");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add link", exact: true })
    .click();
  await expect(editor.locator("a")).toHaveText("Selected words");
  await expect(editor.locator("a")).toHaveAttribute(
    "href",
    "https://example.com"
  );
});

test("Code blocks do not offer prose formatting", async ({ page }) => {
  const editor = await selectedText(page, "```const ok = true;");
  await expect(editor.locator("pre")).toContainText("const ok = true;");
  await expect(
    page.getByRole("toolbar", { name: "Text formatting" })
  ).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`Toolbar and custom menu fit a narrow editor in ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 768, height: 900 });
    const editor = await selectedText(page);
    const toolbar = page.getByRole("toolbar", { name: "Text formatting" });
    const box = await toolbar.boundingBox();
    expect(box).not.toBeNull();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(768);
    await page.getByRole("button", { name: "Text style" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Heading 1", exact: true })
    ).toBeVisible();
    await page.screenshot({
      path: `../../.audit/files-sync/screenshots/editor-toolbar-${theme}.png`,
    });
    await page.keyboard.press("Escape");
    await expect(editor).toBeFocused();
  });
}

test("Formatting only changes the selected word and supports undo", async ({
  page,
}) => {
  const editor = await selectedText(page);
  await page.keyboard.press("ArrowRight");
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Shift+ArrowLeft");
  }
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(editor.locator("strong")).toHaveText("words");
  await expect(editor).toHaveText("Selected words");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor.locator("strong")).toHaveCount(0);
});

test("Cancel and invalid links preserve the selected text", async ({
  page,
}) => {
  const editor = await selectedText(page);
  await page.getByRole("button", { name: "Add link", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Link address" })
    .fill("javascript:alert(1)");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add link", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(editor.locator("a")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(editor).toBeFocused();
  await page.keyboard.press("ControlOrMeta+b");
  await expect(editor.locator("strong")).toHaveText("Selected words");
});

test("Dismissing the style menu into another input does not steal focus", async ({
  page,
}) => {
  await selectedText(page);
  await page.getByRole("button", { name: "Text style" }).click();
  const search = page.getByRole("textbox", { name: "Search files" });
  await search.click();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(search).toBeFocused();
});
