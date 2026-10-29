import { expect } from "@playwright/test";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`Home headers share geometry and tabs · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    for (const [view, title, tab] of [
      ["activity", "Activity", "All"],
      ["drafts", "Drafts & sent", "Drafts"],
      ["threads", "Threads", "Following"],
      ["later", "Later", "In progress"],
      ["huddles", "Huddles", null],
    ] as const) {
      await page.goto(`/dev/chat?view=${view}`);
      const heading = page.getByRole("heading", { name: title, exact: true });
      await expect(heading).toBeVisible();
      const geometry = await heading.evaluate((element) => ({
        height: element.parentElement?.getBoundingClientRect().height,
        font: getComputedStyle(element).fontSize,
        weight: getComputedStyle(element).fontWeight,
      }));
      expect(geometry).toEqual({ height: 44, font: "15px", weight: "600" });
      if (tab) {
        const active = page
          .getByRole("navigation", {
            name: title === "Drafts & sent" ? "Drafts and sent" : title,
            exact: true,
          })
          .getByRole("link", { name: new RegExp(`^${tab}`) });
        await expect(active).toBeVisible();
        expect((await active.boundingBox())?.height).toBe(38);
        await expect(active).toHaveCSS("font-weight", "700");
        await expect(active).toHaveCSS("font-size", "13px");
        const overflow = await active.evaluate((element) => {
          const row = element.closest("header");
          if (!row) {
            throw new Error("Missing tab header");
          }
          return row.scrollHeight - row.clientHeight;
        });
        expect(overflow).toBe(0);
      }
      await page.screenshot({ path: `/tmp/home-${view}-${theme}.png` });
    }
  });

  test(`Plan hover stays compact and disclosure works · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
    const plan = page.locator("[data-plan]").first();
    const trigger = plan.getByRole("button").first();
    await expect
      .poll(
        () =>
          trigger.evaluate((element) =>
            Object.keys(element).some((key) => key.startsWith("__reactProps"))
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    await trigger.scrollIntoViewIfNeeded();
    const width = (await trigger.boundingBox())?.width ?? 0;
    expect(width).toBeLessThan((await plan.boundingBox())?.width ?? 0);
    await trigger.hover();
    const article = plan.locator("xpath=ancestor::article");
    await expect(article).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await page.screenshot({ path: `/tmp/home-plan-${theme}.png` });
    await trigger.press("Enter");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
}
