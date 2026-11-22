import { expect, type Page, test } from "@playwright/test";

const PIXEL = Buffer.from(
  "UklGRjYAAABXRUJQVlA4ICoAAACQAQCdASoCAAIAAgA0JaACdLoAA5gA/u4KZ/43jwK8l2V/+tt383sqAAA=",
  "base64"
);

const GLOW = '[data-design="glow-dither"]';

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

test("new tab search opens when typing anywhere and settles back on Escape", async ({
  page,
}) => {
  await openNewTab(page);
  const search = page.getByRole("combobox", { name: "Search commands" });
  const results = page.locator('[data-design="new-tab-search-results"]');
  await expect(search).toBeFocused();
  const resting = await search.boundingBox();

  await page.keyboard.type("ca");
  await expect(search).toHaveValue("ca");
  await expect(results).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(results).toHaveCount(0);
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  expect(await search.boundingBox()).toEqual(resting);

  await page
    .locator('[data-design="new-tab"]')
    .click({ position: { x: 40, y: 200 } });
  await expect(results).toHaveCount(0);
  await expect(search).toBeFocused();
  await page.keyboard.type("x");
  await expect(search).toHaveValue("x");
  await expect(results).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "New tab background" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page
    .locator('[data-design="new-tab"]')
    .click({ position: { x: 40, y: 200 } });
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.type("ca");
  await expect(search).toHaveValue("ca");
  await expect(page.locator('[data-design="new-tab"]')).toBeVisible();
});

test("new tab background uploads, survives a reload and can be removed", async ({
  page,
}) => {
  await openNewTab(page);
  const backdrop = page.locator('[data-design="new-tab-backdrop"]');
  await expect(backdrop.locator("img")).toHaveCount(0);
  await expect(backdrop.locator(GLOW)).toBeVisible();
  await page
    .getByLabel("Upload background")
    .setInputFiles({ name: "bg.webp", mimeType: "image/webp", buffer: PIXEL });
  await expect(backdrop.locator("img")).toBeVisible();

  await openNewTab(page);
  await expect(backdrop.locator("img")).toBeVisible();

  await page.getByRole("button", { name: "New tab background" }).click();
  await page.getByRole("menuitem", { name: "Remove background" }).click();
  await expect(backdrop.locator("img")).toHaveCount(0);
  await expect(backdrop.locator(GLOW)).toBeVisible();
});
