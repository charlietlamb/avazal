import { expect, type Locator, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.use({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 3 });

const CHAIN = `ENG-${"9".repeat(12)}`;
const OVERFLOW = /^\+\d+$/;
const OPAQUE_RGB = /^rgb\(/;
const DARK = /\bdark\b/;

const expectSolidTile = async (chip: Locator) => {
  await expect(chip).toBeVisible();
  await expect(chip).toHaveCSS("background-color", OPAQUE_RGB);
  await expect(chip).toHaveCSS("opacity", "1");
  const { ring, neighbourRing, overlap } = await chip.evaluate((element) => {
    const neighbour = element.previousElementSibling;
    return {
      ring: getComputedStyle(element).boxShadow,
      neighbourRing: neighbour && getComputedStyle(neighbour).boxShadow,
      overlap:
        (neighbour?.getBoundingClientRect().right ?? 0) -
        element.getBoundingClientRect().left,
    };
  });
  expect(ring).not.toBe("none");
  expect(ring).toBe(neighbourRing);
  expect(overlap).toBeGreaterThan(0);
};

for (const theme of ["light", "dark"] as const) {
  test(`chain avatar overflow is opaque in ${theme} mode`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await openLedger(page, "/chains", { bulk: false, extreme: true });

    const root = page.locator("html");
    if (theme === "dark") {
      await expect(root).toHaveClass(DARK);
    } else {
      await expect(root).not.toHaveClass(DARK);
    }

    const row = page.locator(`a[href="/chains/${CHAIN}"]`);
    const listChip = row.getByText("+5", { exact: true });
    await expectSolidTile(listChip);
    await row.screenshot({ path: info.outputPath(`chains-${theme}.png`) });

    await row.click();
    const sidebar = page
      .getByRole("complementary")
      .filter({ hasText: "People" });
    await expectSolidTile(sidebar.getByText(OVERFLOW));
    await sidebar.screenshot({ path: info.outputPath(`chain-${theme}.png`) });
  });
}
