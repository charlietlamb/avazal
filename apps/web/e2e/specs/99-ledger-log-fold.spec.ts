import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

test.setTimeout(180_000);
mockOnly();
test.use({ viewport: { width: 1440, height: 900 } });

const HEAD_OPEN = /[?&]open=evt_checks_head/;
const SELECTED = /bg-selected/;
const CI_LINT = /CI \/ lint/;
const CHECKS_BADGE = /^\d+ checks$/;
const TALLY = /1 failed\W+9 passed\W+1 skipped/;
const CHECKS_URL =
  /^https:\/\/github\.com\/avazal\/avazal\/commit\/02f29da7c41e8b9d3f6a5c2e1b0d9f8e7a6c5b4d\/checks\?check_suite_id=/;

const scrollOf = (page: Page) => page.getByTestId("log-scroll");

const paneOf = (page: Page) =>
  page.getByRole("complementary", { name: "Event" });

const checkRows = (page: Page) =>
  scrollOf(page).locator("button", { hasText: "ran checks on" });

const fold = (page: Page, count: number) =>
  scrollOf(page).locator("button", {
    has: page.getByTitle(`${count} checks`, { exact: true }),
  });

const opened = (id: string) => new RegExp(`[?&]open=${id}(&|$)`);

const expectCheckPane = async (page: Page) => {
  const pane = paneOf(page);
  await expect(pane).toContainText("Commit");
  await expect(pane).toContainText("02f29da");
  await expect(pane).toContainText("Outcome");
  await expect(
    pane.getByRole("link", { name: "View on GitHub" })
  ).toHaveAttribute("href", CHECKS_URL);
};

test("repeated checks fold into one counted row that opens its latest check and expands in place", async ({
  page,
}, info) => {
  await openLedger(page, "/");
  const big = fold(page, 11);
  await expect(big).toHaveAttribute("aria-expanded", "false");
  await expect(big.getByTitle("1 failed")).toBeVisible();
  await expect(big.getByTitle("9 passed")).toBeVisible();
  await expect(big.getByTitle("1 skipped")).toBeVisible();
  await expect(big).toContainText(TALLY);
  await expect(big.getByTitle("11 events")).toHaveCount(0);
  await expect(big).not.toContainText("×");
  await expect(fold(page, 2)).toBeVisible();
  await expect(checkRows(page)).toHaveCount(4);
  await page.screenshot({ path: info.outputPath("log-folded.png") });

  const top = await scrollOf(page).locator("button").first().boundingBox();
  await big.click();
  await expect(big).toHaveAttribute("aria-expanded", "true");
  await expect(checkRows(page)).toHaveCount(15);
  await expect(page).toHaveURL(HEAD_OPEN);
  await expect(checkRows(page).nth(4)).toHaveClass(SELECTED);
  await expect(paneOf(page)).toBeVisible();
  const latest = page.url();
  expect(
    (await scrollOf(page).locator("button").first().boundingBox())?.y
  ).toBe(top?.y);

  const child = checkRows(page).nth(5);
  await child.click();
  await expect(page).toHaveURL(HEAD_OPEN);
  await expect(page).not.toHaveURL(latest);
  await expect(child).toHaveClass(SELECTED);
  await expectCheckPane(page);
  await page.screenshot({ path: info.outputPath("log-check-pane.png") });

  await big.focus();
  await page.keyboard.press("Enter");
  await expect(big).toHaveAttribute("aria-expanded", "false");
  await expect(checkRows(page)).toHaveCount(4);
  await expect(big).toHaveClass(SELECTED);
  await page.keyboard.press("Enter");
  await expect(checkRows(page)).toHaveCount(15);
});

test("a standalone check row opens the pane with its commit, outcome and GitHub run", async ({
  page,
}) => {
  await openLedger(page, "/");
  const row = checkRows(page).filter({ hasText: "e088093" });
  await row.getByText("e088093").click();
  await expect(page).toHaveURL(opened("evt_checks_other"));
  await expect(row).toHaveClass(SELECTED);
  await expect(paneOf(page)).toContainText("Outcome");
  await page.goBack();
  await expect(paneOf(page)).toHaveCount(0);
});

test("j and k step over a folded run as one row", async ({ page }) => {
  await openLedger(page, "/");
  await scrollOf(page).locator("button", { hasText: "#1184" }).first().click();
  await expect(page).toHaveURL(opened("evt_01log1042githubmerged1184"));

  const pane = paneOf(page);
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

test("the chain timeline's checks row opens its latest check and each listed check opens itself", async ({
  page,
}, info) => {
  await openLedger(page, "/chains/ENG-418");
  const checks = page.locator("main ol > li", { hasText: "7d41c0e" });
  const header = checks.locator("button").first();
  await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(opened("evt_checkrun_8204"));

  const lint = checks
    .getByRole("list", { name: "Checks" })
    .getByRole("button", { name: CI_LINT });
  await lint.click();
  await expect(page).toHaveURL(opened("evt_checkrun_8200"));
  await expect(lint).toHaveClass(SELECTED);
  const pane = paneOf(page);
  await expect(pane).toContainText("7d41c0e");
  await expect(pane).toContainText("Passed");
  await expect(pane).toContainText("CI / lint");
  await expect(pane).toContainText("GitHub Actions");
  await expect(
    pane.getByRole("link", { name: "View on GitHub" })
  ).toHaveAttribute("href", "https://github.com/avazal/avazal/runs/8200");
  await page.screenshot({ path: info.outputPath("chain-check-pane.png") });

  await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "false");
  await expect(header).toHaveClass(SELECTED);
  await expect(page).toHaveURL(opened("evt_checkrun_8200"));
});

test("the event pane's chain card opens a folded check and its expanded rows in place", async ({
  page,
}, info) => {
  await openLedger(page, "/?open=evt_checks_late1");
  const card = paneOf(page).getByRole("region", { name: "Chain" });
  const run = card
    .locator("button", { has: page.getByTitle(CHECKS_BADGE) })
    .first();
  await expect(run).not.toContainText("×");
  await page.screenshot({ path: info.outputPath("pane-mini-folded.png") });
  await run.click();
  await expect(page).not.toHaveURL(opened("evt_checks_late1"));
  const shown = page.url();
  await card
    .locator("button:not([aria-current])", { hasText: "02f29da" })
    .first()
    .click();
  await expect(page).not.toHaveURL(shown);
  await expectCheckPane(page);
  await page.screenshot({ path: info.outputPath("pane-mini-open.png") });
});

test("chain timeline rows hover with room, centred on their rail dot", async ({
  page,
}, info) => {
  await openLedger(page, "/chains/ENG-418");
  const step = page.locator("main ol > li", { hasText: "7d41c0e" });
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
