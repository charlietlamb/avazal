import { mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";

(async () => {
  const browser = await chromium.launch({ headless: true });
  const dir = "design-plans/qa-rich-components";
  mkdirSync(dir, { recursive: true });
  for (const theme of ["dark", "light"] as const) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      colorScheme: theme,
      recordVideo: { dir: `${dir}/video`, size: { width: 1440, height: 1000 } },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      `${process.env.RICH_QA_URL ?? "http://localhost:3017"}/dev/chat?state=types&conversation=chcv_c0types`,
      { waitUntil: "domcontentloaded" }
    );
    const table = page.locator("[data-rich-table]");
    await expect(table).toBeAttached({ timeout: 60_000 });
    const toggle = page.getByRole("button", {
      name: "Review 2 account updates Changes are ready for review",
    });
    await expect
      .poll(
        () =>
          toggle.evaluate((e) =>
            Object.keys(e).some((k) => k.startsWith("__reactProps"))
          ),
        { timeout: 60_000 }
      )
      .toBe(true);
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
    await table.getByRole("button", { name: "Next page", exact: true }).click();
    await expect(table.getByText("Meridian", { exact: true })).toBeVisible();
    await table.getByRole("textbox").fill("north");
    await expect(table.locator("tbody tr")).toHaveCount(1);
    await expect(table.getByText("Northwind", { exact: true })).toBeVisible();
    await table.getByRole("textbox").fill("");
    await table.getByRole("button", { name: "Revenue", exact: true }).click();
    await table.getByRole("button", { name: "Revenue ↑", exact: true }).click();
    await expect(table.locator("tbody tr").first()).toContainText("Tidewater");
    await page.screenshot({ path: `${dir}/${theme}-table.png` });
    const chart = page.locator("[data-rich-chart]").first();
    await chart.scrollIntoViewIfNeeded();
    await chart.getByRole("button", { name: "Thu · Revenue: 1,300" }).focus();
    await expect(chart.locator("[aria-live]")).toHaveText(
      "Thu · Revenue: 1,300"
    );
    await page.screenshot({ path: `${dir}/${theme}-charts.png` });
    const wrapper = table.locator("..");
    await wrapper.evaluate((e) => {
      e.style.width = "300px";
      e.style.maxWidth = "300px";
    });
    await table.scrollIntoViewIfNeeded();
    expect(
      await table.evaluate((e) => e.scrollWidth - e.clientWidth)
    ).toBeLessThanOrEqual(1);
    await expect
      .poll(() => chart.locator("svg").first().getAttribute("viewBox"))
      .toBe("0 0 300 230");
    await page.screenshot({ path: `${dir}/${theme}-narrow.png` });
    expect(errors).toEqual([]);
    console.log(
      theme,
      "PASS collapse, carousel, filter, pagination, numeric sort, keyboard chart detail, 300px containment; no page errors"
    );
    await context.close();
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
