import { expect, type Page, test } from "@playwright/test";

const SHEET = "/dev/todo-sheet";
const CARD = '[data-design="board-card"]';
const QUANTITY = "Quantity add ons in stripe checkout?";

const open = async (page: Page, board = "board-by-priority") => {
  await page.goto(`${SHEET}?board=${board}`);
  await expect(page.locator(CARD).first()).toBeVisible({ timeout: 60_000 });
};

const lane = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

const card = (page: Page, title: string) =>
  page.locator(CARD).filter({ hasText: title });

test.describe("todo board", () => {
  test("lays every priority out as a lane, empty or not, with counts", async ({
    page,
  }) => {
    await open(page);
    for (const name of ["High", "Medium", "Low", "No priority"]) {
      await expect(lane(page, name)).toBeVisible();
    }
    await expect(lane(page, "Medium").locator(CARD)).toContainText([QUANTITY]);
    await expect(
      card(page, QUANTITY).locator("[data-design=todo-comments]")
    ).toContainText("2");
  });

  test("dragging a card shows a neutral drop target and moves it to that lane", async ({
    page,
  }) => {
    await open(page);
    const high = lane(page, "High");
    const before = await high.locator(CARD).count();
    await card(page, QUANTITY).hover();
    await page.mouse.down();
    const box = await high.boundingBox();
    await page.mouse.move((box?.x ?? 0) + 40, (box?.y ?? 0) + 40, {
      steps: 8,
    });
    const drop = high.locator("[data-design=board-drop]");
    await expect(drop).toBeVisible();
    const fill = await drop.evaluate(
      (element) => getComputedStyle(element).backgroundColor
    );
    expect(fill).not.toContain("255, 0");
    const [, , blue] = fill.match(/\d+/g)?.map(Number) ?? [];
    const [red] = fill.match(/\d+/g)?.map(Number) ?? [];
    expect(blue).toBe(red);
    await page.mouse.up();
    await expect(high.locator(CARD)).toHaveCount(before + 1);
    await expect(high.locator(CARD)).toContainText([QUANTITY]);
    await expect(drop).toHaveCount(0);
  });

  test("a card opens the item with its comments", async ({ page }) => {
    await open(page);
    await card(page, QUANTITY).click();
    const pane = page.getByRole("complementary", { name: "Item details" });
    await expect(pane).toContainText(QUANTITY);
    await expect(pane).toContainText("Comments");
  });

  test("loading draws lane skeletons, not a table", async ({ page }) => {
    await page.goto(`${SHEET}?board=board-loading`);
    await expect(page.locator("[data-design=board-skeleton]")).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator("[data-design=todo-skeleton]")).toHaveCount(0);
  });
});
