import { expect } from "@playwright/test";
import { test } from "../design-test";
import { viewRendered, viewSource } from "../document-modes";

test("Inline Markdown shortcuts, undo and mode switches preserve edits", async ({
  page,
}) => {
  await page.goto("/dev/files");
  await viewSource(page);
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.fill("");
  await viewRendered(page);
  const rich = page.getByRole("textbox", { name: "Document editor" });
  await rich.click();
  await page.keyboard.type("## A heading");
  await expect(rich.locator("h2")).toHaveText("A heading");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- A list item");
  await expect(rich.locator("li")).toHaveText("A list item");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("Bold text");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(rich.locator("strong")).toHaveText("Bold text");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(rich).not.toContainText("Bold text");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(rich.locator("strong")).toHaveText("Bold text");
  await viewSource(page);
  await expect(source).toContainText("## A heading");
  await expect(source).toContainText("**Bold text**");
  const saved = await source.innerText();
  await viewRendered(page);
  await expect(page.locator(".document-prose strong")).toHaveText("Bold text");
  await expect(rich.locator("li")).toHaveText("A list item");
  await viewSource(page);
  await expect.poll(() => source.innerText()).toBe(saved);
});

test("Inline checkboxes retain Markdown state and support undo", async ({
  page,
}) => {
  await page.goto("/dev/files");
  const rich = page.getByRole("textbox", { name: "Document editor" });
  const task = rich.getByRole("checkbox", {
    name: "Agree retention wording for 7.2 with Ana",
  });
  await task.check();
  await expect(task).toBeChecked();
  await rich.press("ControlOrMeta+z");
  await expect(task).not.toBeChecked();
  await task.focus();
  await task.press("Space");
  await expect(task).toBeChecked();
  await viewSource(page);
  await expect(
    page.getByRole("textbox", { name: "Markdown document" })
  ).toContainText("[x] Agree retention wording");
});

for (const theme of ["light", "dark"] as const) {
  test(`Files editor preserves source and immediate rich edits · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/files");
    await expect(
      page.getByRole("heading", { name: "Northwind pilot plan" })
    ).toBeVisible({ timeout: 20_000 });
    await page.screenshot({
      path: info.outputPath(`files-rendered-${theme}.png`),
    });
    await viewSource(page);
    const source = page.getByRole("textbox", { name: "Markdown document" });
    await expect(source).toBeVisible();
    const original = await source.innerText();
    await viewRendered(page);
    const rich = page.getByRole("textbox", { name: "Document editor" });
    await expect(rich).toBeVisible();
    await viewSource(page);
    await expect.poll(() => source.innerText()).toBe(original);
    await source.fill(
      "# Unicode 👩🏽‍💻\n\nمرحبا 中文 café\n\n- [ ] Task\n\n```ts\nconst x = 1;\n```"
    );
    await viewRendered(page);
    await expect(rich).toBeVisible();
    await rich.click();
    await rich.press("ControlOrMeta+End");
    await rich.pressSequentially(" extra");
    await viewSource(page);
    await expect(source).toContainText("extra");
    await expect(source).toContainText("مرحبا 中文 café");
    await page.screenshot({
      path: info.outputPath(`files-source-${theme}.png`),
    });
  });
}

test("Files source keeps unsupported syntax and sanitizes preview", async ({
  page,
}) => {
  await page.goto("/dev/files");
  await viewSource(page);
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.fill("---\ntitle: Preserve\n---\n\n# Doc");
  const original = await source.innerText();
  await viewRendered(page);
  await expect(
    page.getByText(
      "This document has frontmatter. Use Markdown to preserve it."
    )
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toHaveCount(0);
  await viewSource(page);
  await expect.poll(() => source.innerText()).toBe(original);
  await source.fill(
    '<script>window.__documentAttack = true</script>\n\n[unsafe](javascript:alert(1))\n\n<img src="invalid" onerror="window.__documentAttack=true">'
  );
  await viewRendered(page);
  await expect(page.locator(".document-prose")).toContainText("unsafe");
  await expect(
    page.locator(
      ".document-prose script, .document-prose [onerror], .document-prose a[href^='javascript:']"
    )
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => Reflect.get(window, "__documentAttack"))
  ).toBeUndefined();
  await page.setViewportSize({ width: 768, height: 700 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  ).toBe(false);
});

test("Selection toolbar formats text and preserves keyboard selection", async ({
  page,
}, info) => {
  await page.goto("/dev/files");
  await viewSource(page);
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.fill("# Toolbar\n\nFormat this text");
  await viewRendered(page);
  const rich = page.getByRole("textbox", { name: "Document editor" });
  await rich.locator("p").click({ clickCount: 3 });
  const toolbar = page.getByRole("toolbar", { name: "Text formatting" });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(rich.locator("strong")).toHaveText("Format this text");
  await rich.press("Alt+F10");
  await expect(toolbar.getByLabel("Text style")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    toolbar.getByRole("button", { name: "Bold", exact: true })
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(rich.locator("em")).toHaveText("Format this text");
  await toolbar.getByRole("button", { name: "Add link", exact: true }).click();
  await page.getByLabel("Link address").fill("https://example.com/docs");
  await page
    .getByRole("button", { name: "Add link", exact: true })
    .last()
    .click();
  await expect(rich.locator("a")).toHaveAttribute(
    "href",
    "https://example.com/docs"
  );
  await page.screenshot({ path: info.outputPath("files-toolbar.png") });
  await viewSource(page);
  await expect(source).toContainText("# Toolbar");
  await expect(source).toContainText("https://example.com/docs");
  await expect(source).toContainText("Format this text");
});

for (const markdown of ["# Draft\n\nHello", "* Hello"]) {
  test(`Rich Enter keeps editing without injecting HTML: ${markdown}`, async ({
    page,
  }) => {
    await page.goto("/dev/files");
    await viewSource(page);
    const source = page.getByRole("textbox", { name: "Markdown document" });
    await source.fill(markdown);
    await viewRendered(page);
    const rich = page.getByRole("textbox", { name: "Document editor" });
    await rich.locator("p").last().click({ clickCount: 3 });
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(rich).toBeVisible();
    await page.keyboard.type("New paragraph");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(rich).toBeVisible();
    await page.keyboard.type("After blank line");
    await viewSource(page);
    await expect(source).toContainText("New paragraph");
    await expect(source).toContainText("After blank line");
    await expect(source).not.toContainText("<br");
    await viewRendered(page);
    await expect(rich).toBeVisible();
    await expect(rich).toContainText("After blank line");
  });
}

test("Rich compatibility stays fixed while typing and revalidates on entry", async ({
  page,
}) => {
  await page.goto("/dev/files");
  await viewSource(page);
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.fill("Plain text");
  await viewRendered(page);
  const rich = page.getByRole("textbox", { name: "Document editor" });
  await rich.locator("p").click({ clickCount: 3 });
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type(" <widget>still editing</widget>");
  await expect(rich).toBeVisible();
  await expect(rich).toContainText("<widget>still editing</widget>");
  await viewSource(page);
  await expect(source).toContainText("still editing");
  const typed = await source.innerText();
  await viewRendered(page);
  await expect(rich).toHaveCount(0);
  await viewSource(page);
  await expect.poll(() => source.innerText()).toBe(typed);
  await source.fill(
    "```html\n<div>keep this code</div>\n```\n\n<!-- Preserve comment -->"
  );
  const authored = await source.innerText();
  await viewRendered(page);
  await expect(rich).toHaveCount(0);
  await expect(
    page.getByText(
      "This document contains embedded content. Use Markdown to preserve it."
    )
  ).toBeVisible();
  await viewSource(page);
  await expect.poll(() => source.innerText()).toBe(authored);
  await source.fill("```html\nplain\n```");
  await viewRendered(page);
  await rich.locator("pre").click({ clickCount: 3 });
  await page.keyboard.type("<div>code remains editable</div>");
  await expect(rich).toBeVisible();
  await expect(rich.locator("pre")).toContainText(
    "<div>code remains editable</div>"
  );
  await viewSource(page);
  await expect(source).toContainText("<div>code remains editable</div>");
});

test("File search reveals matches inside collapsed folders", async ({
  page,
}) => {
  await page.goto("/dev/files");
  const folder = page.getByRole("button", { name: "customers", exact: true });
  const file = page.getByRole("button", {
    name: "northwind-pilot.md",
    exact: true,
  });
  await folder.click();
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await expect(file).toBeHidden();
  await page.getByRole("searchbox", { name: "Filter files" }).fill("Northwind");
  await expect(file).toBeVisible();
  await page.getByRole("searchbox", { name: "Filter files" }).fill("");
  await expect(
    page.getByRole("button", { name: "harbor-renewal.md", exact: true })
  ).toBeVisible();
});
