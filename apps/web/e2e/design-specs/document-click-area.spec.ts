import { expect } from "@playwright/test";
import { test } from "../design-test";
import { viewRendered, viewSource } from "../document-modes";

for (const side of ["left", "right"]) {
  test(`clicking the ${side} gutter edits the adjacent line`, async ({
    page,
  }) => {
    await page.goto("/dev/canvas-outline");
    const editor = page.getByRole("textbox", { name: "Document editor" });
    await expect(editor).toBeVisible({ timeout: 20_000 });
    const paragraph = editor.locator("p").first();
    const bounds = await editor.boundingBox();
    const line = await paragraph.boundingBox();
    if (!(bounds && line)) {
      throw new Error("Missing editor bounds");
    }
    await page.mouse.click(
      side === "left" ? bounds.x + 10 : bounds.x + bounds.width - 10,
      line.y + 8
    );
    await page.keyboard.type("CLICK ");
    await expect(paragraph).toContainText("CLICK ");
  });
}

test("blank space below a short document remains editable", async ({
  page,
}) => {
  await page.goto("/dev/canvas-outline");
  await viewSource(page);
  await page
    .getByRole("textbox", { name: "Markdown document" })
    .fill("A short note.");
  await viewRendered(page);
  const editor = page.getByRole("textbox", { name: "Document editor" });
  await expect(editor).toBeVisible();
  const canvas = await page.locator("[data-canvas-scroll]").boundingBox();
  const bounds = await editor.boundingBox();
  if (!(canvas && bounds)) {
    throw new Error("Missing canvas bounds");
  }
  expect(bounds.y + bounds.height).toBeGreaterThanOrEqual(
    canvas.y + canvas.height - 1
  );
  await page.mouse.click(
    bounds.x + bounds.width / 2,
    canvas.y + canvas.height - 20
  );
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Continue here");
  await expect(editor).toContainText("Continue here");
  await viewSource(page);
  await expect(
    page.getByRole("textbox", { name: "Markdown document" })
  ).toContainText("Continue here");
});
