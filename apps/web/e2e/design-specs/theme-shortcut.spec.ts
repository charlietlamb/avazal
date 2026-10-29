import { expect } from "@playwright/test";
import { test } from "../design-test";

test("theme shortcut ignores inputs and both document editors", async ({
  page,
}) => {
  await page.goto("/dev/files");
  const root = page.locator("html");
  const search = page.getByRole("textbox", { name: "Search files" });
  await expect(search).toBeVisible();
  const theme = await root.getAttribute("class");
  await search.pressSequentially("test");
  await expect(search).toHaveValue("test");
  await expect(root).toHaveAttribute("class", theme ?? "");
  await search.fill("");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const rich = page.getByRole("textbox", { name: "Document editor" });
  await rich.click();
  await rich.press("ControlOrMeta+End");
  await rich.pressSequentially(" test typing");
  await expect(rich).toContainText("test typing");
  await expect(root).toHaveAttribute("class", theme ?? "");
  await page.getByRole("button", { name: "Markdown", exact: true }).click();
  const source = page.getByRole("textbox", { name: "Markdown document" });
  await source.click();
  await source.pressSequentially("test");
  await expect(root).toHaveAttribute("class", theme ?? "");
  await page.getByRole("button", { name: "Read", exact: true }).click();
  await page.keyboard.press("t");
  await expect(root).not.toHaveAttribute("class", theme ?? "");
});
