import { expect } from "@playwright/test";
import { test } from "../design-test";
import { viewRendered, viewSource } from "../document-modes";

const CONTENT =
  "---\nkind: project\n---\n\n# Northwind pilot plan\n\n## Next steps\n- [ ] Review `7.2` with Ana\n- Read [Pilot redlines](https://example.com)\n";
for (const theme of ["light", "dark"]) {
  test(`D2 Markdown theme renders and edits in ${theme}`, async ({
    page,
  }, testInfo) => {
    await page.goto("/dev/canvas-outline");
    await viewSource(page);
    const editor = page.getByRole("textbox", { name: "Markdown document" });
    await editor.fill(CONTENT);
    await page.evaluate(
      (value) =>
        document.documentElement.classList.toggle("dark", value === "dark"),
      theme
    );

    await expect(page.locator(".cm-scroller")).toHaveCSS("line-height", "20px");
    await expect(page.locator(".cm-editor")).toHaveCSS("font-size", "13px");
    const heading = editor.getByText("Northwind pilot plan", { exact: true });
    await expect(heading).toHaveCSS("font-weight", "600");
    await expect(heading).toHaveCSS("text-decoration-line", "none");
    await expect(editor.getByText("project", { exact: true })).toHaveCSS(
      "color",
      theme === "dark" ? "rgb(110, 231, 183)" : "rgb(4, 120, 87)"
    );
    await page.screenshot({
      path: testInfo.outputPath(`d2-markdown-${theme}.png`),
    });
    await editor.press("ControlOrMeta+End");
    await editor.press("Enter");
    await page.keyboard.type("Typed after the document");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).not.toContainText("Typed after the document");
    await viewRendered(page);
    await expect(
      page.getByText(
        "This document has frontmatter. Use Markdown to preserve it."
      )
    ).toBeVisible();
    await viewSource(page);
    await expect(editor).toContainText("kind: project");
  });
}
