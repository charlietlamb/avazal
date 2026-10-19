import { expect, test } from "@playwright/test";
import { openTab, type Tab, threadRow } from "../support";

const RAW_ENTITY = /&(#\d+|#x[0-9a-f]+|[a-z]+);/i;

const DECODED: readonly (readonly [Tab, string, string])[] = [
  [
    "updates",
    "Your weekly PostHog digest",
    "What's new with your data this week? You'll find",
  ],
  [
    "updates",
    "Q&A: Pricing <> Packaging",
    'Q&A: "Pricing <> Packaging" Tom\'s notes',
  ],
  ["updates", "Linear weekly digest", "Cycle 42 · Oct 13 – Oct 19"],
  ["updates", "Your receipt from Northwind Labs", "Visa •••• 4242"],
  [
    "needs_reply",
    "Fwd: Northwind diligence list",
    "From: Ana Ruiz <ana@northwind.vc>",
  ],
];

for (const tab of ["needs_reply", "updates", "other"] as const) {
  test(`no raw HTML entities in ${tab} rows`, async ({ page }) => {
    await openTab(page, tab);
    const rows = await page.locator("[data-thread]").allInnerTexts();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => RAW_ENTITY.test(row))).toEqual([]);
  });
}

for (const [tab, subject, snippet] of DECODED) {
  test(`decodes the snippet of "${subject}"`, async ({ page }) => {
    await openTab(page, tab);
    await expect(threadRow(page, subject)).toContainText(snippet);
  });
}

test("the command menu shows decoded subjects", async ({ page }) => {
  await openTab(page, "updates");
  await page.keyboard.press("ControlOrMeta+k");
  const menu = page.getByRole("dialog");
  await menu.getByRole("combobox").fill("Pricing");
  await expect(menu).toContainText("Q&A: Pricing <> Packaging");
  await expect(menu).not.toContainText("&lt;");
});
