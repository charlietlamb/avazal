import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const CHAIN = "/chains/ENG-412";
const CHAIN_ONLY = /\/chains\/ENG-412$/;
const CHAIN_PEEK = /\/chains\/ENG-412\?open=evt_/;
const PERSON = "/people/per_dan6";
const PERSON_ONLY = /\/people\/per_dan6$/;
const PERSON_PEEK = /\/people\/per_dan6\?open=evt_/;

test.setTimeout(180_000);
mockOnly();
test.use({ viewport: { width: 1440, height: 900 } });

const paneOf = (page: Page) =>
  page.getByRole("complementary", { name: "Event" });

const chainRows = (page: Page) =>
  page
    .locator("main ol")
    .first()
    .locator("li > div > button:first-child:not([aria-expanded])");

const selectedIn = (page: Page) => page.locator("main [aria-current=true]");

test("a chain event opens beside the timeline, survives a refresh and closes on back", async ({
  page,
}, info) => {
  await openLedger(page, CHAIN);
  const pane = paneOf(page);
  const rows = chainRows(page);
  const top = await rows.first().boundingBox();

  await rows.nth(1).click();
  await expect(page).toHaveURL(CHAIN_PEEK);
  await expect(pane).toBeVisible();
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");
  expect((await rows.first().boundingBox())?.y).toBe(top?.y);
  await expect(pane.getByRole("region", { name: "Chain" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("chain-open.png") });

  const opened = page.url();
  await page.reload();
  await expect(page).toHaveURL(opened);
  await expect(pane).toBeVisible();
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");

  await page.keyboard.press("j");
  await expect(rows.nth(2)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("ArrowUp");
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");
  await pane.getByRole("button", { name: "Next event" }).click();
  await expect(rows.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(page).toHaveURL(CHAIN_PEEK);

  await page.goBack();
  await expect(page).toHaveURL(CHAIN_ONLY);
  await expect(pane).toBeHidden();
  await expect(selectedIn(page)).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: "Chains" })
  ).toHaveCount(0);
});

test("Escape and the close button shut the chain pane in place", async ({
  page,
}) => {
  await openLedger(page, CHAIN);
  const pane = paneOf(page);
  await chainRows(page).nth(1).click();
  await expect(pane).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pane).toBeHidden();
  await expect(page).toHaveURL(CHAIN_ONLY);

  await chainRows(page).nth(2).click();
  await pane.getByRole("button", { name: "Close" }).click();
  await expect(pane).toBeHidden();
  await expect(page).toHaveURL(CHAIN_ONLY);
});

test("a person's activity opens events in place and back closes them", async ({
  page,
}, info) => {
  await openLedger(page, PERSON);
  const pane = paneOf(page);
  const row = page.locator("main section button:not([aria-expanded])").first();
  await row.click();
  await expect(page).toHaveURL(PERSON_PEEK);
  await expect(pane).toBeVisible();
  await expect(row).toHaveAttribute("aria-current", "true");
  await page.screenshot({ path: info.outputPath("person-open.png") });

  const chain = pane.getByRole("region", { name: "Chain" });
  const step = chain.locator("li button:not([aria-expanded])").first();
  await step.click();
  await expect(page).toHaveURL(PERSON_PEEK);
  await expect(step).toHaveAttribute("aria-current", "true");
  await page.screenshot({ path: info.outputPath("person-chain-step.png") });

  await page.goBack();
  await expect(page).toHaveURL(PERSON_ONLY);
  await expect(pane).toBeHidden();
});
