import { expect } from "@playwright/test";
import { test } from "../design-test";
import { viewRendered, viewSource } from "../document-modes";

test("theme shortcut ignores inputs and both document editors", async ({
  page,
}) => {
  await page.goto("/dev/files");
  const root = page.locator("html");
  const search = page.getByRole("searchbox", { name: "Filter files" });
  await expect(search).toBeVisible({ timeout: 20_000 });
  const theme = await root.getAttribute("class");
  await search.pressSequentially("test");
  await expect(search).toHaveValue("test");
  await expect(root).toHaveAttribute("class", theme ?? "");
  await search.fill("");
  const rich = page.getByRole("textbox", { name: "Document editor" });
  await rich.click();
  await rich.press("ControlOrMeta+End");
  await rich.pressSequentially(" test typing");
  await expect(rich).toContainText("test typing");
  await expect(root).toHaveAttribute("class", theme ?? "");
  await viewSource(page);
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.click();
  await source.pressSequentially("test");
  await expect(root).toHaveAttribute("class", theme ?? "");
  await viewRendered(page);
  await expect(
    page.getByRole("button", { name: "View Markdown source", exact: true })
  ).toBeFocused();
  await page.keyboard.press("t");
  await expect(root).not.toHaveAttribute("class", theme ?? "");
});
