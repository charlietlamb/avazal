import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"]) {
  for (const broken of [false, true]) {
    test(`billing app icons and fields stay contained in ${theme}, broken image: ${broken}`, async ({
      page,
    }) => {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      if (broken) {
        await page.route("**/dev/logos/brindle.svg", (route) => route.abort());
      }
      await page.goto("/dev/chat?conversation=chcv_c0billing");
      const row = page
        .locator("[data-message]", { hasText: "Refund request" })
        .first();
      await expect(
        row.getByRole("button", { name: "Approve refund", exact: true })
      ).toBeVisible();
      const avatar = row.locator(":scope > :first-child");
      if (broken) {
        await expect(avatar).toHaveText("B");
      } else {
        await expect(avatar.locator("img")).toBeVisible();
      }
      await expect(avatar).not.toContainText(":brindle:");
      for (const width of [1440, 960]) {
        await page.setViewportSize({ width, height: 1000 });
        const geometry = await avatar.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return {
            width: rect.width,
            height: rect.height,
            overflow: element.scrollWidth - element.clientWidth,
          };
        });
        expect(geometry).toEqual({ width: 36, height: 36, overflow: 0 });
        expect(
          await row.evaluate(
            (element) => element.scrollWidth - element.clientWidth
          )
        ).toBeLessThanOrEqual(1);
        await expect(
          row.getByText("NVIDIA Corporation", { exact: true })
        ).toBeVisible();
        await expect(row.getByText("$1,200.00", { exact: true })).toBeVisible();
      }
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: test.info().outputPath("billing.png") });
    });
  }
}
