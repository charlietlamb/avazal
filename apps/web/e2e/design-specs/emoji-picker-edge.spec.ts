import { expect } from "@playwright/test";
import { test } from "../design-test";

test("Picker keeps missing images contained and serializes skin tones", async ({
  page,
}, info) => {
  await page.route("**/dev/logos/autumn.svg", (route) => route.abort());
  await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
  const editor = page.locator('[contenteditable="true"]').first();
  await expect
    .poll(
      () =>
        editor.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps"))
        ),
      { timeout: 30_000 }
    )
    .toBe(true);
  await page.getByRole("button", { name: "Emoji", exact: true }).click();
  await page.getByRole("tab", { name: "Custom", exact: true }).click();
  const tile = page.getByRole("button", { name: ":autumn:", exact: true });
  await expect(
    tile.getByRole("img", { name: ":autumn: (image unavailable)" })
  ).toBeVisible();
  await expect(tile.locator("img")).toHaveCount(0);
  await page.getByRole("button", { name: "Choose skin tone" }).click();
  await page.getByRole("button", { name: "Medium", exact: true }).click();
  await page.getByRole("tab", { name: "Search", exact: true }).click();
  await page.getByRole("textbox", { name: "Search emoji" }).fill("wave");
  await page.getByRole("button", { name: ":wave:", exact: true }).click();
  const token = editor.locator('[data-token="Emoji"]');
  await expect(token).toHaveAttribute("data-value", "wave");
  await expect(token).toHaveAttribute("data-skin", "4");
  await expect(token).toHaveText("👋🏽");
  await page.getByRole("button", { name: "Emoji", exact: true }).click();
  await page.getByRole("button", { name: "Choose skin tone" }).click();
  await expect(
    page.getByRole("button", { name: "Medium", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("skin-tone-persisted.png") });
});
