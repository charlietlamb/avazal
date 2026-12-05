import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("Use test org signs in and lands on the dashboard", async ({ page }) => {
  const ready = page.waitForResponse((response) =>
    response.url().includes("/api/auth/get-session")
  );
  await page.goto("/");
  await ready;
  await page.getByRole("button", { name: "Use test org" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Log" })
  ).toBeVisible({
    timeout: 120_000,
  });
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await page.goto("/w");
  await expect(page.locator("[data-thread]").first()).toBeVisible();
});
