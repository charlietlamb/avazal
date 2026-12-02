import { expect, type Page, type TestInfo, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const SCROLLER = '[data-design="todo-scroll"] table';
const DISPLAY_MENU = '[data-design="todo-display-menu"]';
const ADD_FIELD = '[data-design="todo-properties-add-field"]';
const FORM = '[data-design="field-form"]';
const GRADIENT = /linear-gradient/u;

const head = (page: Page, name: string) =>
  page.getByRole("button", { name: `${name} field`, exact: true });

const capture = async (page: Page, info: TestInfo, name: string) => {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ animations: "disabled", path });
  await info.attach(name, { path, contentType: "image/png" });
};

const display = (page: Page) =>
  page.getByRole("button", { name: "Display" }).click();

const closeDisplay = async (page: Page) => {
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(page.locator(DISPLAY_MENU)).toBeHidden({ timeout: 500 });
  }).toPass();
};

const scrollLeft = (page: Page) =>
  page.locator(SCROLLER).evaluate((table) => table.scrollLeft);

test.use({ viewport: { width: 1512, height: 945 } });

for (const theme of ["light", "dark"]) {
  test.describe(`agent column reach in ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
      }, theme);
      await page.goto("/dev/todo-sheet?board=agent-field-added");
      await expect(head(page, "Todo")).toBeVisible({ timeout: 60_000 });
      await expectHydrated(page.getByRole("button", { name: "Display" }));
    });

    test("an Agent field added after the standard lanes scrolls into reach beside a frozen title", async ({
      page,
    }, info) => {
      for (const name of [
        "Assignee",
        "Due date",
        "Priority",
        "Message",
        "Context",
        "Agent",
      ]) {
        await expect(head(page, name)).toBeAttached();
      }
      await expect(head(page, "Agent")).not.toBeInViewport({ ratio: 1 });
      await capture(page, info, `01-agent-offscreen-${theme}`);

      const title = await head(page, "Todo").boundingBox();
      await page.locator(SCROLLER).evaluate((table) => {
        table.scrollLeft = table.scrollWidth;
      });
      await expect(head(page, "Agent")).toBeInViewport({ ratio: 1 });
      expect(await head(page, "Todo").boundingBox()).toEqual(title);
      const frozen = page
        .locator(`${SCROLLER} tr[data-row] td:first-child`)
        .first();
      await frozen.hover();
      await expect(frozen).toHaveCSS("background-image", GRADIENT);
      await capture(page, info, `02-agent-reached-${theme}`);
    });

    test("the type picker shows a hidden Agent field here and reveals it", async ({
      page,
    }, info) => {
      await display(page);
      await page
        .locator(DISPLAY_MENU)
        .getByRole("button", { name: "Agent" })
        .click();
      await expect(head(page, "Agent")).toHaveCount(0);

      await page.locator(ADD_FIELD).click();
      const show = page.getByRole("menuitem", { name: "Show Agent here" });
      await expect(show).not.toHaveAttribute("aria-disabled", "true");
      await capture(page, info, `03-picker-show-agent-${theme}`);
      await show.click();

      await expect(head(page, "Agent")).toBeInViewport({ ratio: 1 });
      expect(await scrollLeft(page)).toBeGreaterThan(0);
      await closeDisplay(page);
      await capture(page, info, `04-agent-shown-${theme}`);

      await page.locator(SCROLLER).evaluate((table) => {
        table.scrollLeft = 0;
      });
      await display(page);
      await page.locator(ADD_FIELD).click();
      await page
        .locator("[data-base-ui-tooltip-trigger]", {
          has: page.getByRole("menuitem", { name: "Agent" }),
        })
        .hover();
      await expect(
        page
          .locator("[data-open]")
          .getByText("This list already has an Agent field")
      ).toBeVisible();
    });

    test("a renamed hidden Agent remains searchable by type and name", async ({
      page,
    }) => {
      await head(page, "Agent").click({ position: { x: 12, y: 12 } });
      await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
      await page.getByLabel("Field name").fill("Researcher");
      await page.getByLabel("Field name").press("Enter");
      await expect(page.locator(FORM)).toHaveCount(0);
      await expect(head(page, "Researcher")).toBeAttached();

      await display(page);
      await page
        .locator(DISPLAY_MENU)
        .getByRole("button", { name: "Researcher" })
        .click();
      await expect(head(page, "Researcher")).toHaveCount(0);
      await page.locator(ADD_FIELD).click();
      const search = page.getByRole("textbox", { name: "Search field types" });
      const show = page.getByRole("menuitem", {
        name: "Show Researcher here",
        exact: true,
      });
      await search.fill("Agent");
      await expect(show).toBeVisible();
      await search.fill("Researcher");
      await expect(show).toBeVisible();
      await show.click();
      await expect(head(page, "Researcher")).toBeInViewport({ ratio: 1 });
    });

    test("pane keyboard editing keeps focus out of the matching table cells", async ({
      page,
    }, info) => {
      await page.goto(
        "/dev/todo-sheet?board=custom-fields&item=F0TODOSHEET:Rec003"
      );
      const pane = page.locator('[data-design="todo-pane"]');
      const estimate = pane.locator(
        '[data-cell="Rec003:avz:6f1c2a4e-1b7d-4c55-9a51-0d1f9e3a0b11"]'
      );
      const input = pane.getByRole("textbox", {
        name: "Estimate",
        exact: true,
      });
      await expectHydrated(page.getByRole("button", { name: "Display" }));
      await expect(
        page.locator(SCROLLER).locator('[data-row="Rec003"]')
      ).toBeVisible();

      await estimate.click();
      await input.fill("8");
      await input.press("Enter");
      await expect(estimate).toHaveText("8");
      await expect(estimate).toBeFocused();

      await estimate.press("Enter");
      await input.fill("99");
      await input.press("Escape");
      await expect(estimate).toHaveText("8");
      await expect(estimate).toBeFocused();

      await estimate.press("Enter");
      await input.press("Tab");
      const customer = pane.getByRole("textbox", {
        name: "Customer",
        exact: true,
      });
      await expect(customer).toBeFocused();
      await customer.press("Shift+Tab");
      await expect(input).toBeFocused();
      await input.press("Escape");
      await expect(estimate).toBeFocused();
      await expect(page.locator(SCROLLER).getByRole("textbox")).toHaveCount(0);
      await capture(page, info, `05-pane-keyboard-focus-${theme}`);
    });

    test("a newly added field scrolls into view", async ({ page }) => {
      await display(page);
      await page.locator(ADD_FIELD).click();
      await page.getByRole("menuitem", { name: "Number" }).click();
      await page.getByLabel("Field name").fill("Points");
      await page.getByLabel("Field name").press("Enter");
      await expect(page.locator(FORM)).toHaveCount(0);
      await expect(head(page, "Points")).toBeInViewport({ ratio: 1 });
    });
  });
}
