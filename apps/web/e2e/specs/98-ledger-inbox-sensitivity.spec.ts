import { expect, type Page, test } from "@playwright/test";
import {
  ledger,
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
const QUIET = /^Quiet/;
const EVERYTHING = /^Everything/;

interface Item {
  readonly shownAs?: string;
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
  await expect(row(page, ACME)).toBeVisible();
  await expect(row(page, ROUTINE)).toHaveCount(0);

  const popover = await openTune(page);
  const slider = popover.getByRole("slider", { name: "Sensitivity" });
  await expect(slider).toHaveAttribute("aria-valuetext", QUIET);
  await expect(popover.getByText("hiding 1")).toBeVisible();

  const saved = tuned(page);
  await slider.press("End");
  await saved;
  await expect(slider).toHaveAttribute("aria-valuetext", EVERYTHING);
  await expect(row(page, ROUTINE)).toBeVisible();
  await expect(popover.getByText("hiding 0")).toBeVisible();

  const back = tuned(page);
  await slider.press("Home");
  await back;
  await expect(row(page, ROUTINE)).toHaveCount(0);
});

test("a note that skips code hides the review and says how it was read", async ({
  page,
}) => {
  const listed = await ledger<{ items: readonly Item[] }>(page, "inbox.list", {
    group: "needsYou",
    limit: 50,
  });
  const review = listed.body.items.find((item) => item.shownAs === "decide");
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
