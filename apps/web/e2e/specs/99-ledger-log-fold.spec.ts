import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

test.setTimeout(180_000);
mockOnly();
test.use({ viewport: { width: 1440, height: 900 } });

const ANY_OPEN = /open=/;
const HEAD_OPEN = /[?&]open=evt_checks_head/;
const SELECTED = /bg-selected/;

const scrollOf = (page: Page) => page.getByTestId("log-scroll");

const checkRows = (page: Page) =>
  scrollOf(page).locator("button", { hasText: "ran checks on" });

const fold = (page: Page, count: number) =>
  scrollOf(page).locator("button", { hasText: `${count}×` });

const opened = (id: string) => new RegExp(`[?&]open=${id}(&|$)`);

test("repeated checks fold into one row that expands and collapses in place", async ({
  page,
}, info) => {
  await openLedger(page, "/");
  const big = fold(page, 11);
  await expect(big).toHaveAttribute("aria-expanded", "false");
  await expect(big.getByTitle("1 failed")).toBeVisible();
  await expect(big.getByTitle("9 passed")).toBeVisible();
  await expect(big.getByTitle("1 skipped")).toBeVisible();
  await expect(fold(page, 2)).toBeVisible();
  await expect(checkRows(page)).toHaveCount(4);
  await page.screenshot({ path: info.outputPath("log-folded.png") });

  const top = await scrollOf(page).locator("button").first().boundingBox();
  await big.click();
  await expect(big).toHaveAttribute("aria-expanded", "true");
  await expect(checkRows(page)).toHaveCount(15);
  await expect(page).not.toHaveURL(ANY_OPEN);
  expect(
    (await scrollOf(page).locator("button").first().boundingBox())?.y
  ).toBe(top?.y);
  await page.screenshot({ path: info.outputPath("log-expanded.png") });

  await checkRows(page).nth(4).click();
  await expect(page).toHaveURL(HEAD_OPEN);
  await expect(
    page.getByRole("complementary", { name: "Event" })
  ).toBeVisible();

  await big.focus();
  await page.keyboard.press("Enter");
  await expect(big).toHaveAttribute("aria-expanded", "false");
  await expect(checkRows(page)).toHaveCount(4);
  await page.keyboard.press("Enter");
  await expect(checkRows(page)).toHaveCount(15);
});

test("j and k step over a folded run as one row", async ({ page }) => {
  await openLedger(page, "/");
  await scrollOf(page).locator("button", { hasText: "#1184" }).first().click();
  await expect(page).toHaveURL(opened("evt_01log1042githubmerged1184"));

  const pane = page.getByRole("complementary", { name: "Event" });
  const step = async (key: string, url: RegExp, shows: string) => {
    await page.keyboard.press(key);
    await expect(page).toHaveURL(url);
    await expect(pane).toContainText(shows);
  };
  await expect(pane).toContainText("Ledger ingest for Linear");

  await step("j", opened("evt_checks_late1"), "02f29da");
  await expect(fold(page, 2)).toHaveClass(SELECTED);
  await step("j", opened("evt_checks_other"), "e088093");
  await step("j", HEAD_OPEN, "02f29da");
  await expect(fold(page, 11)).toHaveClass(SELECTED);
  await step("k", opened("evt_checks_other"), "e088093");
  await step("k", opened("evt_checks_late1"), "02f29da");
  await step("k", opened("evt_01log1042githubmerged1184"), "Ledger ingest");
});

test("the chain timeline folds every check on a commit into one tallied row", async ({
  page,
}) => {
  await openLedger(page, "/chains/ENG-418");
  const run = page.locator("main button", { hasText: "13×" });
  await expect(run).toContainText("ran checks on");
  await expect(run.getByTitle("1 failed")).toBeVisible();
  await expect(
    page.getByText("Checks on 02f29da", { exact: true })
  ).toHaveCount(1);
  await run.click();
  await expect(page.locator("main button", { hasText: "13×" })).toHaveCount(0);
  await expect(
    page.locator("main ol button", { hasText: "02f29da" })
  ).toHaveCount(13);
});

test("chain timeline rows hover with room, centred on their rail dot", async ({
  page,
}, info) => {
  await openLedger(page, "/chains/ENG-418");
  const step = page.locator("main ol > li", { hasText: "13×" });
  const row = step.locator("button").first();
  const dot = step.locator(":scope > [aria-hidden] > *").nth(1);
  const before = await step.boundingBox();
  await row.hover();
  await page.screenshot({
    clip: { x: 0, y: (before?.y ?? 0) - 120, width: 1440, height: 260 },
    path: info.outputPath("chain-hover.png"),
  });
  const box = await row.boundingBox();
  const mark = await dot.boundingBox();
  expect(await step.boundingBox()).toEqual(before);
  expect(box?.height).toBe(32);
  expect((box?.y ?? 0) + (box?.height ?? 0) / 2).toBe(
    (mark?.y ?? 0) + (mark?.height ?? 0) / 2
  );
});
