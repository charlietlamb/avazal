import { expect, test } from "@playwright/test";

test("the Show tabs switch hides and restores the tab strip", async ({
  page,
}) => {
  await page.goto("/settings/appearance");
  const tabs = page.getByRole("navigation", { name: "Open tabs" });
  const toggle = page.getByRole("switch", { name: "Show tabs" });
  await expect(toggle).toBeEnabled();
  await expect(toggle).toBeChecked();
  await expect(tabs).toBeVisible();

  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(tabs).toHaveCount(0);
  await expect(page.locator('[data-design="tab-bar"]')).toBeHidden();
  const panelTop = await page
    .locator('[data-design="settings-sidebar"]')
    .evaluate((element) => element.getBoundingClientRect().top);
  expect(panelTop).toBeLessThanOrEqual(8);
  await page.getByRole("button", { name: "Toggle sidebar" }).first().click();
  await expect(page.locator('[data-design="tab-bar"]')).toBeVisible();
  await expect(tabs).toHaveCount(0);
  await page
    .locator('[data-design="tab-bar"]')
    .getByRole("button", { name: "Toggle sidebar" })
    .click();
  await expect(page.locator('[data-design="tab-bar"]')).toBeHidden();

  await page.goto("/chat");
  await expect(page.locator('[data-design="chat-sidebar"]')).toBeVisible();
  await expect(tabs).toHaveCount(0);

  await page.goto("/settings/appearance");
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(tabs).toBeVisible();
  await page.goto("/chat");
  await expect(page.locator('[data-design="chat-sidebar"]')).toBeVisible();
  await expect(tabs).toBeVisible();
});
