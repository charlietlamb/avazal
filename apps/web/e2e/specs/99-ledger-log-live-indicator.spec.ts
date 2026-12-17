import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });

for (const theme of ["light", "dark"] as const) {
  test(`the Log live indicator sits at the right end of the header · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openLedger(page, "/log");

    const header = page.locator("main header").first();
    const title = header.getByRole("heading", { name: "Log" });
    const live = header.getByText("Live", { exact: true });
    const range = page.getByRole("button", { name: "This week" });
    await expect(live).toBeVisible();

    const [headerBox, titleBox, liveBox, rangeBox] = await Promise.all(
      [header, title, live, range].map((locator) => locator.boundingBox())
    );
    expect(headerBox?.height).toBe(52);
    expect(liveBox?.x).toBeGreaterThan((headerBox?.width ?? 0) / 2);
    expect(
      Math.abs(
        (liveBox?.x ?? 0) +
          (liveBox?.width ?? 0) -
          ((rangeBox?.x ?? 0) + (rangeBox?.width ?? 0))
      )
    ).toBeLessThanOrEqual(1);
    expect(titleBox?.x).toBeLessThan(liveBox?.x ?? 0);

    await expect(page.locator("[data-skeleton]")).toHaveCount(0);
    await page.waitForFunction(() =>
      [...document.images].every((image) => image.complete)
    );
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`log-live-indicator-${theme}.png`),
    });
  });
}
