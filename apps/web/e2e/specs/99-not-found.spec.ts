import { expect, type Page, test } from "@playwright/test";

const HOME = /\/$/;

const expectNotFound = async (page: Page) => {
  await page.goto("/no-such-page");
  await expect(
    page.getByRole("heading", { name: "Page not found" })
  ).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Privacy" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back home" }).click();
  await expect(page).toHaveURL(HOME);
};

test("unknown routes show the plain not found page when signed in", async ({
  page,
}) => {
  await expectNotFound(page);
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("unknown routes show the plain not found page", async ({ page }) => {
    await expectNotFound(page);
  });
});
