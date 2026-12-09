import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const OUTSIDER_ASK = `ask_${"01outsiderbatch".padEnd(26, "0")}`;
const OUTSIDER_PHOTO = 'img[src="/demo/avatars/arjun.svg"]';
const SCHEMES = ["light", "dark"] as const;
const JO_PAGE = /\/people\/per_jo$/;
const SAM_REID = /Sam Reid/;
const BATCH_ASK = /batch approvals/;

mockOnly();
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

test("Same person as… links one person into another, keeping the account unlinkable", async ({
  page,
}, info) => {
  await openLedger(page, "/people/per_samreid3");
  await page.getByRole("combobox", { name: "Same person as…" }).click();
  await page.getByRole("combobox", { name: "Find a person" }).fill("Jo");
  const jo = page.getByRole("option", { name: "Jo Park" });
  await expect(jo).toBeVisible();
  await expect(page.getByRole("option", { name: "Sam Reid" })).toHaveCount(0);
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`picker-${scheme}.png`) });
  }

  await jo.click();
  await expect(page).toHaveURL(JO_PAGE);
  await expect(
    page.getByRole("combobox", { name: "Same person as…" })
  ).toBeEnabled();
  const aside = page.locator("aside");
  await expect(aside.getByText("sam@globex.io").first()).toBeVisible();
  await expect(aside.getByRole("button", { name: "Unlink" })).not.toHaveCount(
    0
  );
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`linked-${scheme}.png`) });
  }

  await page.goto("/people");
  await expect(page.getByRole("link", { name: SAM_REID })).toHaveCount(0);
});

test("Same person as… lists a suggested match first", async ({
  page,
}, info) => {
  await openLedger(page, "/people/per_dan6");
  await page.getByRole("combobox", { name: "Same person as…" }).click();
  await expect(page.getByRole("option").first()).toContainText("dokafor");
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`suggested-${scheme}.png`) });
  }
});

test("an Inbox asker outside the workspace shows their Slack name and photo in the row and header", async ({
  page,
}, info) => {
  await openLedger(page, `/inbox?open=${OUTSIDER_ASK}`);
  const row = page.getByRole("link", { name: BATCH_ASK }).first();
  await expect(row.getByText("Ayush", { exact: false })).toBeVisible();
  await expect(row.locator(OUTSIDER_PHOTO)).toHaveCount(1);
  await expect(
    page.locator("main").locator(OUTSIDER_PHOTO).first()
  ).toBeVisible();
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: info.outputPath(`inbox-${scheme}.png`) });
  }
});
