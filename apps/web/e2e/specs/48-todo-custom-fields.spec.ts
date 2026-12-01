import {
  expect,
  type Locator,
  type Page,
  type TestInfo,
  test,
} from "@playwright/test";

const ADD_FIELD = '[data-design="todo-add-field"]';
const FORM = '[data-design="field-form"]';
const CREATED = '[data-row="Rec002"] [data-cell^="Rec002:avz:00000000"]';
const ASSIGNED = /Assigned to me/;
const THIS_WEEK = /This week/;
const OPEN = /^Open/;

const head = (page: Page, name: string) =>
  page.getByRole("button", { name: `${name} field`, exact: true });
const openHead = (page: Page, name: string) =>
  head(page, name).click({ position: { x: 12, y: 12 } });
const hint = (page: Page, item: Locator) =>
  page.locator("[data-base-ui-tooltip-trigger]", { has: item });
const tooltip = (page: Page, text: string) =>
  page.locator("[data-open]").getByText(text, { exact: true });
const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name });

const capture = async (page: Page, info: TestInfo, name: string) => {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ animations: "disabled", path });
  await info.attach(name, { path, contentType: "image/png" });
};

test.use({ viewport: { width: 1440, height: 900 } });

for (const theme of ["light", "dark"]) {
  test.describe(`custom fields in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
      await page.goto("/dev/todo-sheet?board=custom-fields");
      await expect(head(page, "Estimate")).toBeVisible();
    });

    test("add, set, scope to views, rename and delete a field", async ({
      page,
    }, info) => {
      await page.locator(ADD_FIELD).click();
      const agent = page.getByRole("menuitem", { name: "Agent" });
      await expect(agent).toHaveAttribute("aria-disabled", "true");
      await hint(page, agent).hover();
      await expect(
        tooltip(page, "Agent fields aren't available yet")
      ).toBeVisible();
      await capture(page, info, `01.1-type-picker-${theme}`);
      await page.getByRole("menuitem", { name: "Number" }).click();

      const form = page.locator(FORM);
      await expect(page.getByLabel("Field name")).toBeFocused();
      await page.getByLabel("Field name").fill("Points");
      await expect(
        form.getByRole("switch", { name: "Sync to Slack" })
      ).toBeDisabled();
      await form.locator('[data-design="field-sync"]').hover();
      await expect(
        tooltip(page, "Slack adds columns only in the desktop app")
      ).toBeVisible();
      await capture(page, info, `05.4-field-form-${theme}`);

      await form.locator('[data-design="field-show-in"]').click();
      await page.getByRole("menuitem", { name: "Assigned to me" }).click();
      await expect(form.locator('[data-design="field-show-in"]')).toHaveText(
        "Show inOpen, Completed, All items, This week"
      );
      await capture(page, info, `02.1-show-in-${theme}`);
      await page.keyboard.press("Escape");
      await page.getByLabel("Field name").press("Enter");
      await expect(form).toHaveCount(0);
      await expect(head(page, "Points")).toBeVisible();
      await expect(page.getByText("Added Points")).toBeVisible();
      await capture(page, info, `01.3-added-${theme}`);

      await page.locator(CREATED).click();
      await page.keyboard.type("8");
      await page.keyboard.press("Enter");
      await expect(page.locator(CREATED)).toHaveText("8");

      await tab(page, ASSIGNED).click();
      await expect(head(page, "Estimate")).toBeVisible();
      await expect(head(page, "Points")).toHaveCount(0);
      await tab(page, THIS_WEEK).click();
      await expect(head(page, "Points")).toBeVisible();
      await tab(page, OPEN).click();

      await head(page, "Points").hover();
      await page.locator('[data-design="avazal-mark"]').last().hover();
      await expect(tooltip(page, "Only in Avazal")).toBeVisible();
      await capture(page, info, `03.1-avazal-mark-${theme}`);

      await openHead(page, "Points");
      await capture(page, info, `04.1-field-menu-${theme}`);
      await page.getByRole("menuitem", { name: "Rename" }).click();
      await expect(page.getByLabel("Field name")).toBeFocused();
      await page.keyboard.type("Story points");
      await page.keyboard.press("Enter");
      await expect(head(page, "Story points")).toBeVisible();
      await expect(page.locator(CREATED)).toHaveText("8");

      await openHead(page, "Story points");
      await page.getByRole("menuitem", { name: "Delete field" }).click();
      const dialog = page.getByRole("dialog", {
        name: "Delete Story points?",
      });
      await expect(dialog).toContainText("and its 1 value");
      await capture(page, info, `04.5-delete-field-${theme}`);
      await dialog.getByRole("button", { name: "Delete field" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(head(page, "Story points")).toHaveCount(0);
      await expect(page.locator(CREATED)).toHaveCount(0);
    });

    test("someone else's field can't be deleted or retyped", async ({
      page,
    }, info) => {
      await openHead(page, "Customer");
      const remove = page.getByRole("menuitem", { name: "Delete field" });
      await expect(remove).toHaveAttribute("aria-disabled", "true");
      await expect(
        page.getByRole("menuitem", { name: "Change type" })
      ).toHaveAttribute("aria-disabled", "true");
      await hint(page, remove).hover();
      await expect(
        tooltip(page, "Only the field's creator can delete it")
      ).toBeVisible();
      await capture(page, info, `04.6-not-creator-${theme}`);
      await page.getByRole("menuitem", { name: "Rename" }).click();
      await page.keyboard.type("Account");
      await page.keyboard.press("Enter");
      await expect(head(page, "Account")).toBeVisible();
    });

    test("a field that fails to add keeps the form open to retry", async ({
      page,
    }, info) => {
      await page.locator(ADD_FIELD).click();
      await page.getByRole("menuitem", { name: "Text" }).click();
      await page.getByLabel("Field name").fill("Fail notes");
      await page.getByLabel("Field name").press("Enter");
      await expect(page.getByRole("alert")).toHaveText(
        "Couldn't add Fail notes"
      );
      await expect(
        page.locator(FORM).getByRole("button", { name: "Try again" })
      ).toBeVisible();
      await capture(page, info, `07.1-add-failed-${theme}`);
    });

    test("the item pane adds a field", async ({ page }, info) => {
      await page.goto(
        "/dev/todo-sheet?board=custom-fields&item=F0TODOSHEET:Rec003"
      );
      await page.locator('[data-design="todo-pane-add-field"]').click();
      await page.getByRole("menuitem", { name: "Date" }).click();
      await page.getByLabel("Field name").fill("Launch");
      await capture(page, info, `pane-add-field-${theme}`);
      await page.getByLabel("Field name").press("Enter");
      await expect(page.locator(FORM)).toHaveCount(0);
      await expect(
        page.locator('[data-design="todo-pane-fields"]')
      ).toContainText("Launch");
    });
  });
}
