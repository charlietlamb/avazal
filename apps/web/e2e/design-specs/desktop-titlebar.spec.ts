import { expect } from "@playwright/test";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`Desktop title bar aligns the sidebar and content · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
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
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-desktop", "")
    );
    const bar = page.locator("[data-tab-strip]");
    const panel = page.locator("main").first();
    const sidebar = page.locator('[data-slot="sidebar-container"]').first();
    for (const width of [1440, 1000]) {
      await page.setViewportSize({ width, height: 900 });
      const bottom = await bar.evaluate(
        (element) => element.getBoundingClientRect().bottom
      );
      expect(bottom).toBe(40);
      expect(
        await panel.evaluate((element) => element.getBoundingClientRect().top)
      ).toBe(bottom);
      expect(
        await sidebar.evaluate((element) => element.getBoundingClientRect().top)
      ).toBe(bottom);
      const tabs = await bar
        .locator('[class~="group/tab"]')
        .evaluateAll((elements) =>
          elements.map((element) => ({
            height: element.getBoundingClientRect().height,
            weight: getComputedStyle(element).fontWeight,
          }))
        );
      expect(tabs.length).toBeGreaterThan(0);
      for (const tab of tabs) {
        expect(tab).toEqual({ height: 28, weight: "500" });
      }
    }
  });
}

test("Mail sidebar and content share the desktop title bar baseline", async ({
  page,
}) => {
  await page.goto("/dev/mail");
  const bar = page.locator("[data-tab-strip]");
  await expect(bar).toBeVisible();
  await expect
    .poll(
      () =>
        bar.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps"))
        ),
      { timeout: 30_000 }
    )
    .toBe(true);
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-desktop", "")
  );
  expect(
    await bar.evaluate((element) => element.getBoundingClientRect().bottom)
  ).toBe(40);
  expect(
    await page
      .locator("main")
      .first()
      .evaluate((element) => element.getBoundingClientRect().top)
  ).toBe(40);
  expect(
    await page
      .locator('[data-slot="sidebar-container"]')
      .first()
      .evaluate((element) => element.getBoundingClientRect().top)
  ).toBe(40);
});

test("Mail and chat reserve the same home-tab space", async ({ page }) => {
  const positions: { x: number; width: number }[][] = [];
  for (const route of [
    "/dev/mail",
    "/dev/chat?state=types&conversation=chcv_c0types",
  ]) {
    await page.goto(route);
    const home = page.locator('[data-design="home-tab"]');
    await expect(home).toBeVisible();
    await page.evaluate(() =>
      document.documentElement.setAttribute("data-desktop", "")
    );
    const sizes: { x: number; width: number }[] = [];
    for (const width of [1440, 1000, 650]) {
      await page.setViewportSize({ width, height: 900 });
      if (width < 672) {
        await expect(home).toBeHidden();
      } else {
        await expect
          .poll(() =>
            home.evaluate((element) => element.getBoundingClientRect().width)
          )
          .toBe(192);
      }
      sizes.push(
        await home.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, width: rect.width };
        })
      );
    }
    positions.push(sizes);
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  expect(positions[0]).toEqual(positions[1]);
});
