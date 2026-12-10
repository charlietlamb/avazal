import { expect, test } from "@playwright/test";

const SHOTS = process.env.E2E_SHOT_DIR;

test("the main card starts after the rail when the sidebar is closed", async ({
  page,
}) => {
  await page.goto("/w/chat");
  await expect(page.locator('[data-design="chat-sidebar"]')).toBeVisible();
  await page.getByRole("button", { name: "Toggle sidebar" }).first().click();
  const reopen = page
    .locator('[data-design="tab-bar"]')
    .getByRole("button", { name: "Toggle sidebar" });
  await expect(reopen).toBeVisible();
  const main = page.locator("[data-pane-grid] main").first();
  const rail = page.getByRole("navigation", { name: "Apps", exact: true });
  await expect(rail).toBeVisible();
  await expect
    .poll(async () => {
      const railEdge = await rail.evaluate(
        (element) => element.getBoundingClientRect().right
      );
      return (
        (await main.evaluate(
          (element) => element.getBoundingClientRect().left
        )) - railEdge
      );
    })
    .toBe(1);
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/sidebar-closed.png` });
  }
  await reopen.click();
  await expect(reopen).toHaveCount(0);
});

test("the Show tabs switch hides and restores the tab strip", async ({
  page,
}) => {
  await page.goto("/w/settings/appearance");
  const home = page
    .getByRole("navigation", { name: "Apps", exact: true })
    .getByRole("link", { name: "Home" });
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

  await home.click();
  await expect(page.locator('[data-design="chat-sidebar"]')).toBeVisible();
  await expect(tabs).toHaveCount(0);

  await page.goto("/w/settings/appearance");
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(tabs).toBeVisible();
  await home.click();
  await expect(page.locator('[data-design="chat-sidebar"]')).toBeVisible();
  await expect(tabs).toBeVisible();
});
