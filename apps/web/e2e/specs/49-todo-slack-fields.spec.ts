import {
  expect,
  type Locator,
  type Page,
  type TestInfo,
  test,
} from "@playwright/test";

const ADD_FIELD = '[data-design="todo-add-field"]';
const FORM = '[data-design="field-form"]';
const TOAST = '[data-design="toast"]';
const DESKTOP_ONLY = "Slack fields change only in the desktop app";
const CHANGE_TYPE = /^Change type/;
const LOCKED_IN_BROWSER = [
  /^Rename$/,
  /^Edit field/,
  CHANGE_TYPE,
  /^Delete field$/,
];

const head = (page: Page, name: string) =>
  page.getByRole("button", { name: `${name} field`, exact: true });
const openHead = (page: Page, name: string) =>
  head(page, name).click({ position: { x: 12, y: 12 } });
const item = (page: Page, name: string) =>
  page.getByRole("menuitem", { name, exact: true });
const hint = (page: Page, target: Locator) =>
  page.locator("[data-base-ui-tooltip-trigger]", { has: target });
const tooltip = (page: Page, text: string) =>
  page.locator("[data-open]").getByText(text, { exact: true });
const avazalMark = (page: Page, name: string) =>
  page
    .locator("span", { has: head(page, name) })
    .locator('[data-design="avazal-mark"]');

const capture = async (page: Page, info: TestInfo, name: string) => {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ animations: "disabled", path });
  await info.attach(name, { path, contentType: "image/png" });
};

const addText = async (page: Page, name: string, sync: boolean) => {
  await page.locator(ADD_FIELD).click();
  await item(page, "Text").click();
  await page.getByLabel("Field name").fill(name);
  const toggle = page
    .locator(FORM)
    .getByRole("switch", { name: "Sync to Slack" });
  await expect(toggle).toBeEnabled();
  if (sync) {
    await toggle.click();
    await expect(page.locator('[data-design="field-sync"]')).toContainText(
      "In Slack"
    );
  }
};

test.use({ viewport: { width: 1440, height: 900 } });

for (const theme of ["light", "dark"]) {
  test.describe(`Slack text fields in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
    });

    test.describe("in the desktop app", () => {
      test.beforeEach(async ({ page }) => {
        await page.goto("/dev/todo-sheet?board=slack-fields");
        await expect(head(page, "Notes")).toBeVisible();
      });

      test("a text field added with Sync to Slack becomes a Slack column", async ({
        page,
      }, info) => {
        await addText(page, "Owner notes", true);
        await capture(page, info, `01.2-sync-on-${theme}`);
        await page.getByLabel("Field name").press("Enter");
        await expect(page.locator(FORM)).toHaveCount(0);
        await expect(head(page, "Owner notes")).toBeVisible();
        await expect(page.getByText("Added Owner notes")).toBeVisible();
        await expect(avazalMark(page, "Owner notes")).toHaveCount(0);
      });

      test("a refused Slack column keeps the form open and adds nothing", async ({
        page,
      }, info) => {
        await addText(page, "Fail notes", true);
        await page.getByLabel("Field name").press("Enter");
        await expect(page.getByRole("alert")).toHaveText(
          "Couldn't add Fail notes"
        );
        await capture(page, info, `07.1-sync-refused-${theme}`);
        await page.keyboard.press("Escape");
        await expect(head(page, "Fail notes")).toHaveCount(0);
      });

      test("an Avazal text field syncs to Slack and copies its values", async ({
        page,
      }, info) => {
        await openHead(page, "Summary");
        await item(page, "Sync to Slack…").click();
        const dialog = page.getByRole("dialog", {
          name: "Sync Summary to Slack?",
        });
        await expect(dialog).toContainText("copies its 4 values");
        await expect(dialog).toContainText("Edits sync both ways");
        await capture(page, info, `04.2-sync-confirm-${theme}`);
        await dialog.getByRole("button", { name: "Sync to Slack" }).click();
        const progress = page
          .locator(TOAST)
          .filter({ hasText: "Copying Summary" });
        await expect(progress).toContainText("Copying Summary to Slack");
        await expect(progress).toContainText("2 of 4");
        await capture(page, info, `04.3-copying-${theme}`);
        await expect(page.getByText("Synced Summary to Slack")).toBeVisible();
        await expect(avazalMark(page, "Summary")).toHaveCount(0);
        await openHead(page, "Summary");
        await expect(item(page, "Sync to Slack…")).toHaveCount(0);
      });

      test("values that didn't copy keep the field in Avazal until Retry", async ({
        page,
      }, info) => {
        await openHead(page, "Summary");
        await item(page, "Rename").click();
        await page.keyboard.type("Partial summary");
        await page.keyboard.press("Enter");
        await openHead(page, "Partial summary");
        await item(page, "Sync to Slack…").click();
        await page.getByRole("button", { name: "Sync to Slack" }).click();
        await expect(
          page.getByText("1 of 4 values didn't reach Slack")
        ).toBeVisible();
        await expect(avazalMark(page, "Partial summary")).toHaveCount(1);
        await capture(page, info, `04.4-partial-${theme}`);
        await page.getByRole("button", { name: "Retry", exact: true }).click();
        await expect(
          page.getByText("Synced Partial summary to Slack")
        ).toBeVisible();
        await expect(avazalMark(page, "Partial summary")).toHaveCount(0);
      });

      test("a Slack field renames in place, and a refused rename rolls back", async ({
        page,
      }, info) => {
        await openHead(page, "Notes");
        await item(page, "Rename").click();
        await expect(page.getByLabel("Field name")).toBeFocused();
        await page.keyboard.type("Story notes");
        await capture(page, info, `04.7-rename-slack-${theme}`);
        await page.keyboard.press("Enter");
        await expect(head(page, "Story notes")).toBeVisible();

        await openHead(page, "Story notes");
        await item(page, "Rename").click();
        await page.keyboard.type("Fail");
        await page.keyboard.press("Enter");
        await expect(page.getByText("Couldn't save Story notes")).toBeVisible();
        await expect(head(page, "Story notes")).toBeVisible();
        await expect(head(page, "Fail")).toHaveCount(0);
      });

      test("deleting a Slack field confirms, then removes the column", async ({
        page,
      }, info) => {
        await openHead(page, "Notes");
        await expect(
          page.getByRole("menuitem", { name: CHANGE_TYPE })
        ).toHaveAttribute("aria-disabled", "true");
        await item(page, "Delete field").click();
        const dialog = page.getByRole("dialog", { name: "Delete Notes?" });
        await expect(dialog).toContainText(
          "Removes the Notes column and its 4 values from the Slack list, for everyone in Slack and Avazal."
        );
        await capture(page, info, `04.8-delete-slack-${theme}`);
        await dialog.getByRole("button", { name: "Delete field" }).click();
        await expect(dialog).toHaveCount(0);
        await expect(head(page, "Notes")).toHaveCount(0);
      });

      test("someone else's Slack field can be renamed but not deleted", async ({
        page,
      }) => {
        await openHead(page, "Risk");
        const remove = item(page, "Delete field");
        await expect(remove).toHaveAttribute("aria-disabled", "true");
        await hint(page, remove).hover();
        await expect(
          tooltip(
            page,
            "Only the field's creator or the list owner can delete it"
          )
        ).toBeVisible();
        await expect(item(page, "Rename")).not.toHaveAttribute(
          "aria-disabled",
          "true"
        );
      });
    });

    test("in the browser a Slack field's settings are read-only", async ({
      page,
    }, info) => {
      await page.goto("/dev/todo-sheet?board=slack-fields-browser");
      await openHead(page, "Notes");
      for (const name of LOCKED_IN_BROWSER) {
        await expect(page.getByRole("menuitem", { name })).toHaveAttribute(
          "aria-disabled",
          "true"
        );
      }
      await expect(item(page, "Sort ascending")).not.toHaveAttribute(
        "aria-disabled",
        "true"
      );
      await hint(page, item(page, "Rename")).hover();
      await expect(tooltip(page, DESKTOP_ONLY)).toBeVisible();
      await capture(page, info, `05.3-browser-slack-menu-${theme}`);
      await page.keyboard.press("Escape");
      await openHead(page, "Summary");
      await expect(item(page, "Sync to Slack…")).toHaveCount(0);
    });
  });
}
