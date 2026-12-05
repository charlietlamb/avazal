import { expect, test } from "@playwright/test";
import { signInWithTestOrg } from "../support";

const OUT =
  "/tmp/hoplite/workspace/repo-repo_1424604809/.hoplite/artifacts/polish";

test.use({ viewport: { width: 1440, height: 900 } });

test("polish shots", async ({ page }) => {
  await signInWithTestOrg(page);
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Dashboard" });
  await expect(nav).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/01-log-desktop.png` });
  await page.screenshot({
    path: `${OUT}/02-log-rows-zoom.png`,
    clip: { x: 240, y: 100, width: 700, height: 260 },
  });
  await nav.getByRole("button", { name: "Charlie Lamb" }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/03-user-menu.png` });
  await page.keyboard.press("Escape");
  await page.goto("/chains");
  await page
    .getByRole("button", { name: "Person Anyone" })
    .click({ timeout: 60_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/04-chains-person-menu.png` });
  await page
    .getByRole("menuitemradio")
    .filter({ hasText: "Charlie Lamb" })
    .click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/05-chains-person-selected.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chains");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/06-chains-narrow.png` });
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/07-sidebar-narrow.png` });
});
