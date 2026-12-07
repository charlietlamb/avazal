import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { startReference } from "../ledger/reference/server";
import { openBoard, openLedger } from "../ledger/support/ledger-page";
import { sideBySide } from "../ledger/support/pixel-diff";

const SHOTS = new URL(
  "../ledger/.parity/02i-pull-request-card/",
  import.meta.url
).pathname;
const CHAIN = "/chains/ENG-412";
const EXTREME = "/chains/ENG-999999999999";

let reference: Awaited<ReturnType<typeof startReference>>;

test.skip(
  Boolean(process.env.VITE_LEDGER_API_URL),
  "reads the in-browser Ledger mock"
);
test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  timezoneId: "UTC",
  locale: "en-GB",
});
test.setTimeout(180_000);

test.beforeAll(async () => {
  reference = await startReference();
});

test.afterAll(() => reference.close());

const timeline = (page: Page) => page.locator("main ol").first();

test("the pull request card says what it is and shows the PR's own state", async ({
  page,
}) => {
  await openLedger(page, CHAIN);
  const list = timeline(page);
  const card = list.locator("li", { hasText: "opened pull request" });

  await expect(card.getByText("#1184")).toBeVisible();
  await expect(card.getByText("Merged", { exact: true })).toBeVisible();
  await expect(card.getByText("Shipped")).toHaveCount(0);
  await expect(card.getByText("avazal/avazal")).toBeVisible();
  await expect(card.getByText("charlie/ledger-linear → main")).toBeVisible();
  await expect(card.getByText("23 files · +412 −38")).toBeVisible();
  await expect(
    card.getByRole("link", { name: "Open on GitHub" })
  ).toHaveAttribute("href", "https://github.com/avazal/avazal/pull/1184");

  await expect(list.getByText("pushed 2 commits to")).toBeVisible();
  await expect(
    list.locator("li", { hasText: "merged" }).getByText("a3f9c21")
  ).toBeVisible();
  await expect(list.getByText("pushed a3f9c21")).toHaveCount(0);
  await expect(page.getByText("Shipped").first()).toBeVisible();
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`board A and the app side by side, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openBoard(page, reference.origin, "02i-pull-request-card");
    const paper = await page
      .locator(`[data-board="${colorScheme}"]`)
      .screenshot();

    await openLedger(page, CHAIN);
    const app = await page
      .locator("main")
      .first()
      .screenshot({ animations: "disabled" });

    mkdirSync(SHOTS, { recursive: true });
    writeFileSync(`${SHOTS}${colorScheme}.png`, sideBySide(paper, app));
  });
}

test("worst-case pull requests and messages stay text and stay in their column", async ({
  page,
}) => {
  await openLedger(page, EXTREME, { bulk: false, extreme: true });
  const list = timeline(page);
  const card = list.locator("li", { hasText: "opened pull request" });

  await expect(card.getByText("Draft", { exact: true })).toBeVisible();
  await expect(card.getByText("<script>", { exact: false })).toBeVisible();
  await expect(
    list.locator("li", { hasText: "asked about it in" }).getByText("<script>", {
      exact: false,
    })
  ).toBeVisible();
  await expect(
    list.locator("li", { hasText: "Deployed Supercali" }).getByText("Webhook")
  ).toBeVisible();
  expect(await page.evaluate(() => "__xss" in window)).toBe(false);
  await expect(page.locator('main img[src="x"]')).toHaveCount(0);

  const overflow = await page.evaluate(() => {
    const main = document.querySelector("main");
    return [document.scrollingElement, main].map((element) =>
      element ? element.scrollWidth - element.clientWidth : 0
    );
  });
  expect(overflow).toEqual([0, 0]);

  const [cardBox, listBox] = await Promise.all([
    card.locator("div.rounded-md").first().boundingBox(),
    list.boundingBox(),
  ]);
  expect(cardBox && listBox).toBeTruthy();
  expect((cardBox?.x ?? 0) + (cardBox?.width ?? 0)).toBeLessThanOrEqual(
    (listBox?.x ?? 0) + (listBox?.width ?? 0) + 1
  );

  mkdirSync(SHOTS, { recursive: true });
  await card.screenshot({ path: `${SHOTS}extreme-card.png` });
});
