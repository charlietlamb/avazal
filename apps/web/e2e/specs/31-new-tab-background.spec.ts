import { expect, type Page, test } from "@playwright/test";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const openNewTab = async (page: Page) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      "avazal:tabs:v1",
      JSON.stringify([{ id: "calendar", kind: "section" }])
    )
  );
  await page.goto("/calendar");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-desktop", "")
  );
  const tab = page.locator('[data-tab-id="calendar"]');
  await tab.hover();
  await tab.locator("[data-tab-close]").click();
  await expect(page.locator('[data-design="new-tab"]')).toBeVisible();
};

test("new tab background uploads, survives a reload and can be removed", async ({
  page,
}) => {
  await openNewTab(page);
  const backdrop = page.locator('[data-design="new-tab-backdrop"]');
  await expect(backdrop).toHaveCount(0);
  await page
    .getByLabel("Upload background")
    .setInputFiles({ name: "bg.png", mimeType: "image/png", buffer: PIXEL });
  await expect(backdrop.locator("img")).toBeVisible();

  await openNewTab(page);
  await expect(backdrop.locator("img")).toBeVisible();

  await page.getByRole("button", { name: "New tab background" }).click();
  await page.getByRole("menuitem", { name: "Remove background" }).click();
  await expect(backdrop).toHaveCount(0);
});
