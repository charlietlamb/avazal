import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";

async function openEditor(page: Page, markdown = "") {
  await page.goto("/dev/files");
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByRole("textbox", { name: "Markdown document" }).fill(markdown);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await expect(editor).toBeVisible();
  await editor.click();
  return editor;
}

for (const [prefix, selector] of [
  ["# ", "h1"],
  ["## ", "h2"],
  ["### ", "h3"],
  ["- ", "ul > li"],
  ["* ", "ul > li"],
  ["+ ", "ul > li"],
  ["1. ", "ol > li"],
  ['" ', "blockquote"],
] as const) {
  test(`Notion block shortcut ${JSON.stringify(prefix)}`, async ({ page }) => {
    const editor = await openEditor(page);
    await page.keyboard.type(prefix);
    await page.keyboard.type("Example");
    await expect(editor.locator(selector)).toHaveText("Example");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Next");
    if (selector.includes("li")) {
      await expect(editor.locator(selector)).toHaveCount(2);
    } else {
      await expect(
        editor.locator(":scope > p").filter({ hasText: "Next" })
      ).toHaveText("Next");
    }
  });
}

for (const [input, selector, text] of [
  ["**bold**", "strong", "bold"],
  ["*italic*", "em", "italic"],
  ["~strike~", "del", "strike"],
  ["`inline`", "code", "inline"],
] as const) {
  test(`Notion inline shortcut ${input}`, async ({ page }) => {
    const editor = await openEditor(page);
    await page.keyboard.type(input);
    await expect(editor.locator(selector)).toHaveText(text);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor.locator(selector)).toHaveCount(0);
  });
}

test("Notion divider is immediate and leaves a place to type", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("--");
  await expect(editor).toHaveText("--");
  await page.keyboard.type("-");
  await expect(editor.locator("hr")).toHaveCount(1);
  await page.keyboard.type("After divider");
  await expect(editor.locator(":scope > p")).toHaveText("After divider");
  await expect(editor.locator("hr")).toHaveCount(1);
});

test("Notion code fence converts immediately and Enter stays in code", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("```");
  await expect(editor.locator("pre")).toBeVisible();
  await page.keyboard.type("const a = 1;");
  await page.keyboard.press("Enter");
  await page.keyboard.type("const b = 2;");
  await expect(editor.locator("pre")).toHaveText("const a = 1;\nconst b = 2;");
});

test("Notion task shortcut starts at the top level and continues unchecked", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("[] ");
  await page.keyboard.type("First task");
  await expect(editor.getByRole("checkbox")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second task");
  await expect(editor.getByRole("checkbox")).toHaveCount(2);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Outside tasks");
  await expect(
    editor.locator(":scope > p").filter({ hasText: "Outside tasks" })
  ).toHaveText("Outside tasks");
});

test("Notion lists indent, outdent and exit on empty Enter", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("- First");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second");
  await page.keyboard.press("Tab");
  await expect(editor.locator("ul ul li")).toHaveText("Second");
  await page.keyboard.press("Shift+Tab");
  await expect(editor.locator("ul ul")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Outside list");
  await expect(
    editor.locator(":scope > p").filter({ hasText: "Outside list" })
  ).toHaveText("Outside list");
});

test("Notion plain-text Markdown paste becomes formatted blocks", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const editor = await openEditor(page);
  await page.evaluate(() =>
    navigator.clipboard.writeText(
      "## Pasted heading\n\n- Pasted bullet\n- [ ] Pasted task\n\n**Pasted bold**"
    )
  );
  await editor.press("ControlOrMeta+v");
  await expect(editor.locator("h2")).toHaveText("Pasted heading");
  await expect(editor.locator("strong")).toHaveText("Pasted bold");
  await expect(editor.getByRole("checkbox")).toHaveCount(1);
});

test("Notion repeated Shift+Enter stays within the same paragraph", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("Line one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Line three");
  await expect(editor.locator("p")).toHaveCount(1);
  await expect(editor.locator("p br")).toHaveCount(2);
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(editor.locator("p")).toHaveCount(1);
  await expect(editor.locator("p br")).toHaveCount(2);
});

test("Notion Backspace on an empty heading returns to the previous block", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("Previous");
  await page.keyboard.press("Enter");
  await page.keyboard.type("## ");
  await expect(editor.locator("h2")).toHaveCount(1);
  await page.keyboard.press("Backspace");
  await expect(editor.locator("h2")).toHaveCount(0);
  await page.keyboard.type(" continued");
  await expect(editor.locator("p")).toHaveText("Previous continued");
});

test("Task edits and subsequent unchecked tasks survive a Markdown round trip", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("[x] Completed");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Next task");
  const checks = editor.getByRole("checkbox");
  await expect(checks).toHaveCount(2);
  await expect(checks.nth(0)).toBeChecked();
  await expect(checks.nth(1)).not.toBeChecked();
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await expect(source).toContainText("[x] Completed");
  await expect(source).toContainText("[ ] Next task");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(checks.nth(0)).toBeChecked();
  await expect(checks.nth(1)).not.toBeChecked();
});

test("Code block keeps Markdown markers literal", async ({ page }) => {
  const editor = await openEditor(page);
  await page.keyboard.type("```");
  await expect(editor.locator("pre")).toBeVisible();
  await page.keyboard.type("## heading **bold** [] task ---");
  await expect(editor.locator("pre")).toHaveText(
    "## heading **bold** [] task ---"
  );
  await expect(editor.locator("h2, strong, input, hr")).toHaveCount(0);
});

for (const [key, selector] of [
  ["b", "strong"],
  ["i", "em"],
  ["e", "code"],
  ["Shift+s", "del"],
] as const) {
  test(`Notion formatting shortcut Mod+${key}`, async ({ page }) => {
    const editor = await openEditor(page);
    await page.keyboard.type("Formatted");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press(`ControlOrMeta+${key}`);
    await expect(editor.locator(selector)).toHaveText("Formatted");
  });
}

test("Markdown paste retains tables and literal unsupported content", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const editor = await openEditor(page);
  await page.evaluate(() =>
    navigator.clipboard.writeText(
      "| Name | State |\n| --- | --- |\n| Avazal | Ready |"
    )
  );
  await editor.press("ControlOrMeta+v");
  await expect(editor.locator("table")).toContainText("Avazal");
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await page.getByRole("textbox", { name: "Markdown document" }).fill("");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await editor.click();
  await page.evaluate(() =>
    navigator.clipboard.writeText(
      "---\ntitle: Preserve this\n---\n\n<!-- keep comment -->"
    )
  );
  await editor.press("ControlOrMeta+v");
  await expect(editor).toContainText("title: Preserve this");
  await expect(editor).toContainText("<!-- keep comment -->");
  await expect(editor.locator("hr")).toHaveCount(0);
});

for (const [name, markdown, selector] of [
  ["code", "```js\nconst ok = true;\n```", "pre"],
  ["table", "| Name |\n| --- |\n| Avazal |", "table"],
  ["quote", "> Quoted text", "blockquote"],
  ["list", "- First\n- Second", "ul"],
  ["task", "- [ ] Check this", "ul"],
  ["divider", "---", "hr"],
] as const) {
  test(`Terminal ${name} has a clickable paragraph after opening and round trip`, async ({
    page,
  }) => {
    const editor = await openEditor(page, markdown);
    await expect(editor.locator(selector)).toBeVisible();
    const after = editor.locator(":scope > p:last-child");
    await expect(after).toBeVisible();
    await after.click();
    await page.keyboard.type("Outside block");
    await expect(after).toHaveText("Outside block");
    await expect(editor.locator(selector)).not.toContainText("Outside block");
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(after).toHaveText("Outside block");
  });
}

test("Arrow Down exits terminal code, Arrow Up returns, Enter keeps code newlines", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await page.keyboard.type("```first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second");
  await page.keyboard.press("Enter");
  await page.keyboard.type("third");
  await expect(editor.locator("pre")).toContainText("third");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("Outside");
  await expect(editor.locator(":scope > p:last-child")).toHaveText("Outside");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.type(" returned");
  await expect(editor.locator("pre")).toContainText("returned");
});

for (const seed of [1, 17, 99]) {
  test(`Block boundary edit/delete/undo cycle seed ${seed}`, async ({
    page,
  }) => {
    const editor = await openEditor(page, "```\npreserved\n```");
    for (let step = 0; step < 4; step++) {
      const after = editor.locator(":scope > p:last-child");
      await after.click();
      const text = `Text ${seed * (step + 1)} café 👋`;
      await page.keyboard.insertText(text);
      await expect(after).toHaveText(text);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(after).toBeEmpty();
      await expect(editor.locator("pre")).toHaveText("preserved");
      await page.keyboard.press("Backspace");
      await expect(editor.locator(":scope > p")).toHaveCount(1);
      await page.getByRole("button", { name: "Markdown", exact: true }).click();
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await expect(editor.locator(":scope > p")).toHaveCount(1);
      await expect(editor.locator("pre")).toHaveText("preserved");
    }
  });
}
