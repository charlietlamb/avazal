import { expect, type Page, test } from "@playwright/test";
import { mockOnly } from "../ledger/support/tier";

mockOnly();

test.use({ viewport: { width: 1280, height: 720 } });

const matches = (page: Page) =>
  page.locator("section", {
    has: page.getByRole("heading", { name: "Possible matches" }),
  });

for (const colorScheme of ["light", "dark"] as const) {
  test(`shows possible matches with their evidence (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/people");
    const section = matches(page);
    await expect(section.getByText("dokafor")).toBeVisible();
    await expect(
      section.getByText("Similar profile photo · Similar name").first()
    ).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath(`people-matches-${colorScheme}.png`),
    });
  });
}

test("Link merges the two rows and Not the same dismisses the pair", async ({
  page,
}) => {
  await page.goto("/people");
  const section = matches(page);
  const dan = section.locator("div", { hasText: "dokafor" }).last();
  await dan.getByRole("button", { name: "Link" }).click();
  await expect(section.getByText("dokafor")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "dokafor" })).toHaveCount(0);

  const priya = section.locator("div", { hasText: "priya-r-acme" }).last();
  await priya.getByRole("button", { name: "Not the same" }).click();
  await expect(section.getByText("priya-r-acme")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "priya-r-acme" })).toBeVisible();
});
