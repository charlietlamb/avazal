import { expect } from "@playwright/test";
import { test } from "../design-test";
import { expectHydrated } from "../hydration";

const TOGGLE = "Review 2 account updates Changes are ready for review";
const HYDRATION_TIMEOUT_MS = 60_000;
const NARROW_PX = 300;

for (const theme of ["light", "dark"] as const) {
  test(`rich components collapse, page, filter, sort and stay contained · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
    const table = page.locator("[data-rich-table]");
    await expect(table).toBeAttached({ timeout: HYDRATION_TIMEOUT_MS });
    const toggle = page.getByRole("button", { name: TOGGLE });
    await expectHydrated(toggle, HYDRATION_TIMEOUT_MS);
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(
      page.getByText("Northwind · Pro → Scale", { exact: true })
    ).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    const carousel = page.getByRole("region", { name: "Cards" });
    const height = await carousel.evaluate(
      (e) => e.getBoundingClientRect().height
    );
    await page.getByRole("button", { name: "Next card", exact: true }).click();
    await expect(
      carousel.getByText("Harbor PM", { exact: true })
    ).toBeVisible();
    expect(
      Math.abs(
        (await carousel.evaluate((e) => e.getBoundingClientRect().height)) -
          height
      )
    ).toBeLessThan(1);
    await page
      .getByRole("button", { name: "Previous card", exact: true })
      .click();

    await table.scrollIntoViewIfNeeded();
    await table.getByRole("button", { name: "Next", exact: true }).click();
    await expect(table.getByText("Meridian", { exact: true })).toBeVisible();
    await table.getByRole("textbox").fill("north");
    await expect(table.locator("tbody tr")).toHaveCount(1);
    await expect(table.getByText("Northwind", { exact: true })).toBeVisible();
    await table.getByRole("textbox").fill("");
    await table.getByRole("button", { name: "Revenue", exact: true }).click();
    await table.getByRole("button", { name: "Revenue ↑", exact: true }).click();
    await expect(table.locator("tbody tr").first()).toContainText("Tidewater");

    const chart = page.locator("[data-rich-chart]").first();
    await chart.scrollIntoViewIfNeeded();
    await chart.getByRole("button", { name: "Thu · Revenue: 1,300" }).focus();
    await expect(chart.locator("[aria-live]")).toHaveText(
      "Thu · Revenue: 1,300"
    );

    await table.locator("..").evaluate((e, width) => {
      e.style.width = `${width}px`;
      e.style.maxWidth = `${width}px`;
    }, NARROW_PX);
    await table.scrollIntoViewIfNeeded();
    expect(
      await table.evaluate((e) => e.scrollWidth - e.clientWidth)
    ).toBeLessThanOrEqual(1);
    await expect
      .poll(() => chart.locator("svg").first().getAttribute("viewBox"))
      .toBe(`0 0 ${NARROW_PX} 230`);
  });
}
