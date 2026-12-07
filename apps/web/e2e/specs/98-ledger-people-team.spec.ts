import { expect, type Page, test } from "@playwright/test";
import { mockOnly } from "../ledger/support/tier";

mockOnly();

test.use({ viewport: { width: 1280, height: 720 } });

const group = (page: Page, title: string) =>
  page.locator("section", {
    has: page.getByRole("heading", { level: 2, name: title, exact: true }),
  });

for (const colorScheme of ["light", "dark"] as const) {
  test(`teammates who never joined Avazal sit under Team, external people under Outside (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/people");
    const team = group(page, "Team");
    const outside = group(page, "Outside");
    for (const name of ["Charlie Lamb", "Owen Grant", "ogrant"]) {
      await expect(team.getByRole("link", { name })).toBeVisible();
    }
    for (const name of ["Jo Park", "Sam Reid"]) {
      await expect(outside.getByRole("link", { name })).toBeVisible();
      await expect(team.getByRole("link", { name })).toHaveCount(0);
    }
    await expect(outside.getByRole("link", { name: "Owen Grant" })).toHaveCount(
      0
    );
    await page.screenshot({
      path: test.info().outputPath(`people-team-${colorScheme}.png`),
    });
  });
}
