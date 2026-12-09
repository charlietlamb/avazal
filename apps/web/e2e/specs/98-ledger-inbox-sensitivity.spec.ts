import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  ledger,
  type Row,
  SEED_TIMEOUT_MS,
  seedBoard,
} from "../ledger/inbox-scenarios-seed";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1280, height: 800 } });

const ROUTINE = /update the handbook link/;
const ACME = /Acme says their webhook retries/;
const NOTE = "Ignore code events.";
const HIDING_ONE = /^\d+ in Inbox · 1 hidden$/;
const HIDING_NONE = /^\d+ in Inbox · 0 hidden$/;

interface Item {
  readonly reason?: Row["reason"];
  readonly title: string;
}

const tuned = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.url().endsWith("/v1/inbox.tune") && response.status() === 200
  );

const openTune = async (page: Page) => {
  await page.getByRole("button", { name: "Tune Inbox" }).click();
  return page.getByRole("dialog");
};

const shown = (popover: Locator) =>
  popover.locator("[data-design=inbox-shown]");

const row = (page: Page, name: RegExp | string) =>
  page.locator("section").getByRole("link", { name });

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(SEED_TIMEOUT_MS);
  const page = await browser.newPage();
  await seedBoard(page);
  await page.close();
});

test("quiet by default; Everything brings the routine ask back", async ({
  page,
}) => {
  await page.goto("/inbox");
  await expect(row(page, "Cap Acme webhook retry backoff")).toBeVisible();
  await expect(row(page, ACME)).toHaveCount(0);
  await expect(row(page, ROUTINE)).toHaveCount(0);

  const popover = await openTune(page);
  const levels = popover.getByRole("radiogroup", { name: "Sensitivity" });
  const quiet = levels.getByRole("radio", { name: "Quiet" });
  const balanced = levels.getByRole("radio", { name: "Balanced" });
  const everything = levels.getByRole("radio", { name: "Everything" });
  await expect(quiet).toBeChecked();
  await expect(quiet).toHaveAccessibleDescription(
    "Only what clearly needs you"
  );
  await expect(everything).toHaveAccessibleDescription("Every ask");
  await expect(shown(popover)).toHaveText(HIDING_ONE);

  const saved = tuned(page);
  await everything.click();
  await saved;
  await expect(everything).toBeChecked();
  await expect(row(page, ROUTINE)).toBeVisible();
  await expect(shown(popover)).toHaveText(HIDING_NONE);

  const stepped = tuned(page);
  await everything.press("ArrowLeft");
  await stepped;
  await expect(balanced).toBeChecked();
  await expect(balanced).toBeFocused();

  const back = tuned(page);
  await balanced.press("ArrowLeft");
  await back;
  await expect(quiet).toBeChecked();
  await expect(row(page, ROUTINE)).toHaveCount(0);
  await expect(shown(popover)).toHaveText(HIDING_ONE);
});

test("a note that skips code hides the review and says how it was read", async ({
  page,
}) => {
  const listed = await ledger<{ items: readonly Item[] }>(page, "inbox.list", {
    group: "needsYou",
    limit: 50,
  });
  const review = listed.body.items.find((item) => item.reason === "review");
  if (review === undefined) {
    throw new Error("The board has no review to decide");
  }
  await page.goto("/inbox");
  await expect(row(page, review.title)).toBeVisible();

  const popover = await openTune(page);
  const note = popover.getByRole("textbox", { name: "Note" });
  const saved = tuned(page);
  await note.fill(NOTE);
  await note.press("Tab");
  await saved;
  await expect(popover.getByText("Leaving out code")).toBeVisible();
  await expect(row(page, review.title)).toHaveCount(0);
  await expect(row(page, ACME)).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the tuned popover, ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/inbox");
    const popover = await openTune(page);
    await expect(popover.getByText("Leaving out code")).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`inbox-tune-${colorScheme}.png`),
      animations: "disabled",
    });
  });
}

test("clearing the note restores the Inbox", async ({ page }) => {
  await page.goto("/inbox");
  const popover = await openTune(page);
  const note = popover.getByRole("textbox", { name: "Note" });
  const saved = tuned(page);
  await note.fill("");
  await note.press("Tab");
  await saved;
  await expect(popover.getByText("Leaving out code")).toHaveCount(0);
  const counts = await ledger<{ hidden: number }>(page, "inbox.counts");
  expect(counts.body.hidden).toBe(1);
});
