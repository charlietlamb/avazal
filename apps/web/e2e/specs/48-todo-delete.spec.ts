import { expect, type Page, test } from "@playwright/test";

const ROW = '[data-design="todo-row"][data-row="Rec003"]';
const NEXT_TITLE =
  '[data-design="todo-title"] button[data-cell="Rec005:Title"]';
const TITLE = "Quantity add ons in stripe checkout?";

const open = async (page: Page, board = "01-views-open") => {
  await page.goto(`/dev/todo-sheet?board=${board}&item=F0TODOSHEET:Rec003`);
  await expect(page.locator(ROW)).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Item details" })
  ).toBeVisible();
};

const pane = (page: Page) =>
  page.getByRole("complementary", {
    name: "Item details",
    includeHidden: true,
  });
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Delete issue?", exact: true });
const confirm = (page: Page) =>
  dialog(page).getByRole("button", { name: "Delete issue", exact: true });
const requestDelete = async (page: Page) => {
  await pane(page).getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Delete issue…" }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(
    dialog(page).getByRole("button", { name: "Cancel" })
  ).toBeFocused();
};

test.use({ viewport: { width: 1440, height: 1000 } });

for (const theme of ["light", "dark"]) {
  test.describe(`delete issue in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
    });

    test("confirmation cancels with Cancel and Escape, then deletes and focuses the next row", async ({
      page,
    }, info) => {
      await open(page);
      const row = page.locator(ROW);
      await row.hover();
      await row.getByRole("button", { name: "Item actions" }).click();
      await page.getByRole("menuitem", { name: "Delete issue…" }).click();
      await expect(dialog(page)).toBeVisible();
      await expect(
        dialog(page).getByRole("button", { name: "Cancel" })
      ).toBeFocused();
      await expect(row).toContainText(TITLE);
      const path = info.outputPath(`delete-confirmation-${theme}.png`);
      await page.screenshot({ animations: "disabled", path });
      await info.attach(`delete-confirmation-${theme}`, {
        path,
        contentType: "image/png",
      });
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(
        row.getByRole("button", { name: "Item actions" })
      ).toBeFocused();
      await expect(row).toContainText(TITLE);
      await expect(pane(page)).toBeVisible();
      await requestDelete(page);
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      await expect(
        pane(page).getByRole("button", { name: "Item actions" })
      ).toBeFocused();
      await expect(row).toContainText(TITLE);
      await expect(pane(page)).toBeVisible();
      await requestDelete(page);
      await confirm(page).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(row).toHaveCount(0);
      await expect(pane(page)).toHaveCount(0);
      await expect(page.locator(NEXT_TITLE)).toBeFocused();
      await expect(page.locator('[data-design="todo-row"]')).toHaveCount(7);
    });

    test("right-click deletion retains cancellation and next-row focus", async ({
      page,
    }) => {
      await open(page);
      const row = page.locator(ROW);
      const title = row.locator('[data-design="todo-title"] button[data-cell]');
      await title.click({ button: "right" });
      await page.getByRole("menuitem", { name: "Delete issue…" }).click();
      await expect(dialog(page)).toBeVisible();
      await expect(
        dialog(page).getByRole("button", { name: "Cancel" })
      ).toBeFocused();
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(row).toContainText(TITLE);
      await expect(
        row.getByRole("button", { name: "Item actions" })
      ).toBeFocused();
      await title.click({ button: "right" });
      await page.getByRole("menuitem", { name: "Delete issue…" }).click();
      await confirm(page).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(row).toHaveCount(0);
      await expect(pane(page)).toHaveCount(0);
      await expect(page.locator(NEXT_TITLE)).toBeFocused();
    });

    test("a rejected delete keeps the issue and dialog available", async ({
      page,
    }, info) => {
      await open(page, "32-editing-save-failed");
      await requestDelete(page);
      await confirm(page).click();
      await expect(dialog(page).getByRole("alert")).toContainText(
        "Slack didn't accept deleting this issue"
      );
      await expect(confirm(page)).toBeEnabled();
      await expect(page.locator(ROW)).toContainText(TITLE);
      await expect(pane(page)).toBeVisible();
      await page.screenshot({
        animations: "disabled",
        path: info.outputPath(`delete-failure-${theme}.png`),
      });
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(page.locator(ROW)).toContainText(TITLE);
    });

    test("deleting the last issue focuses New item", async ({ page }) => {
      await open(page, "delete-single");
      await requestDelete(page);
      await confirm(page).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(page.locator('[data-design="todo-row"]')).toHaveCount(0);
      await expect(pane(page)).toHaveCount(0);
      await expect(page.locator('[data-design="todo-new-item"]')).toBeFocused();
    });

    test("the separate chat detail pane hosts confirmation and closes after deletion", async ({
      page,
    }, info) => {
      await page.goto(
        "/dev/chat?state=design&conversation=chcv_c0design&item=F0LAUNCHLIST:Rec0CREDIT"
      );
      await expect(pane(page)).toBeVisible();
      await expect(
        pane(page).locator('[data-design="todo-pane-title"]')
      ).toContainText("Credit balance on pilot dashboard");
      await requestDelete(page);
      await page.screenshot({
        animations: "disabled",
        path: info.outputPath(`delete-chat-pane-${theme}.png`),
      });
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(pane(page)).toBeVisible();
      await expect(
        pane(page).getByRole("button", { name: "Item actions" })
      ).toBeFocused();
      await requestDelete(page);
      await confirm(page).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(pane(page)).toHaveCount(0);
      await expect(
        page.getByText("You don’t have access to this todo", { exact: true })
      ).toHaveCount(0);
    });

    test("read-only issues have no delete action in the row or detail menu", async ({
      page,
    }) => {
      await open(page, "33-editing-read-only-list");
      await pane(page).getByRole("button", { name: "Item actions" }).click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expect(
        page.getByRole("menuitem", { name: "Delete issue…" })
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page.locator(ROW).hover();
      await page
        .locator(ROW)
        .getByRole("button", { name: "Item actions" })
        .click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expect(
        page.getByRole("menuitem", { name: "Delete issue…" })
      ).toHaveCount(0);
    });
  });
}
