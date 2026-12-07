import { expect, test } from "@playwright/test";
import { openMergePair } from "../ledger/support/merge-pair";

const LOADED = 60_000;
const PERSON_PAGE = /\/people\/per_[^/]+$/;
const SCHEMES = ["light", "dark"] as const;

test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });
test.setTimeout(180_000);

test("Same person as… shows linking, then one person named after the Slack account", async ({
  page,
}, info) => {
  const pair = await openMergePair(page);
  const githubRow = page.getByRole("link", { name: pair.github });
  await expect(async () => {
    await page.reload();
    await expect(githubRow).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: LOADED });
  await githubRow.click();
  const heading = (name: string) =>
    page.getByRole("heading", { level: 2, name, exact: true });
  await expect(heading(pair.github)).toBeVisible();

  const picker = page.getByRole("combobox", { name: "Same person as…" });
  await picker.click();
  await page.getByRole("combobox", { name: "Find a person" }).fill(pair.slack);
  const before = await picker.boundingBox();
  await page.getByRole("option", { name: pair.slack }).click();

  await expect(picker).toHaveAttribute("aria-busy", "true");
  await expect(picker).toBeDisabled();
  await expect(picker).toContainText("Linking…");
  expect((await picker.boundingBox())?.width).toBe(before?.width);
  const aside = page.locator("aside");
  await expect(aside.getByText(pair.github, { exact: true })).toBeVisible();
  await expect(aside.getByText(pair.slack, { exact: true })).toBeVisible();

  await expect(page).toHaveURL(PERSON_PAGE);
  await expect(heading(pair.slack)).toBeVisible();
  await expect(
    page.locator("main").locator(`img[src="${pair.slackImage}"]`).first()
  ).toBeVisible();
  await expect(aside.getByRole("button", { name: "Unlink" })).toHaveCount(2);
  await expect(page.getByText(pair.githubEvent).first()).toBeVisible({
    timeout: LOADED,
  });
  await expect(page.getByText(pair.slackEvent).first()).toBeVisible();
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`merged-${scheme}.png`) });
  }

  await page.getByRole("main").getByRole("link", { name: "People" }).click();
  await expect(page.getByRole("link", { name: pair.slack })).toHaveCount(1);
  await expect(page.getByRole("link", { name: pair.github })).toHaveCount(0);
});
