import { expect } from "@playwright/test";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`Files editor preserves source and immediate rich edits · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/files");
    await expect(
      page.getByRole("heading", { name: "Northwind pilot plan" })
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`files-read-${theme}.png`) });
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    const source = page.getByRole("textbox", { name: "Markdown document" });
    await expect(source).toBeVisible();
    const original = await source.innerText();
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const rich = page.getByRole("textbox", { name: "Document editor" });
    await expect(rich).toBeVisible();
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    await expect.poll(() => source.innerText()).toBe(original);
    await source.fill(
      "# Unicode 👩🏽‍💻\n\nمرحبا 中文 café\n\n- [ ] Task\n\n```ts\nconst x = 1;\n```"
    );
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(rich).toBeVisible();
    await rich.click();
    await rich.press("ControlOrMeta+End");
    await rich.pressSequentially(" extra");
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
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
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.fill("---\ntitle: Preserve\n---\n\n# Doc");
  const original = await source.innerText();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(
    page.getByText(
      "This document has frontmatter. Use Markdown to preserve it."
    )
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Document editor" })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  await expect.poll(() => source.innerText()).toBe(original);
  await source.fill(
    '<script>window.__documentAttack = true</script>\n\n[unsafe](javascript:alert(1))\n\n<img src="invalid" onerror="window.__documentAttack=true">'
  );
  await page.getByRole("button", { name: "Read", exact: true }).click();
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
