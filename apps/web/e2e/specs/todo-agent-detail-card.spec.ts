import { expect, type Page, test } from "@playwright/test";
import { expectHydrated } from "../hydration";

const PROFILE_LINK = /agent=captain/;
const CHECKOUT_RUN = /run=arun_checkout/;
const FAILED_RUN = /run=arun_keys/;
const HISTORY = /History/;
const CARD = '[data-design="agent-card"]';
const CONTEXT = '[data-design="agent-breadcrumb"]';
const TITLE = '[data-design="todo-title"] button[data-cell]';

const openTodo = async (page: Page, id: string) => {
  await page
    .locator(`[data-design="todo-row"][data-row="${id}"]`)
    .locator(TITLE)
    .click();
  return page.getByRole("region", { name: "Agent", exact: true });
};

for (const theme of ["light", "dark"]) {
  test(`Todo Agent card in ${theme}`, async ({ page }, info) => {
    await page.addInitScript((value) => {
      localStorage.setItem("theme", value);
    }, theme);

    await page.goto("/dev/todo-sheet?board=agent-card");
    await expectHydrated(page.getByRole("button", { name: "Display" }));
    const section = await openTodo(page, "Rec003");
    const card = section.locator(CARD);
    const profile = card.getByRole("link", { name: "Open Ada" });
    const run = card.getByRole("link", { name: "Open run" });
    const history = card.getByRole("button", { name: "History · 2 agents" });
    const context = card.locator(CONTEXT);

    await expect(profile).toContainText("Ada · Captain");
    await expect(profile).toHaveAttribute("href", PROFILE_LINK);
    await expect(context).toContainText("Capy");
    await expect(context).toContainText("3 crew");
    await expect(context).toContainText("acme/web");
    await expect(context).not.toContainText("Ada");
    await expect(card.getByRole("img", { name: "Needs you" })).toBeVisible();
    await expect(run).toHaveAttribute("href", CHECKOUT_RUN);
    await expect(card).toHaveCSS("border-radius", "8px");

    await section.screenshot({
      path: info.outputPath(`agent-card-${theme}.png`),
    });

    await profile.focus();
    await page.keyboard.press("Tab");
    await expect(run).toBeFocused();
    await expect(run).not.toHaveCSS("box-shadow", "none");
    await page.keyboard.press("Tab");
    await expect(history).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog").getByText("Devin")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(history).toBeFocused();

    const failed = await openTodo(page, "Rec005");
    await expect(failed.getByRole("img", { name: "Failed" })).toBeVisible();
    await expect(
      failed.getByRole("link", { name: "Open run" })
    ).toHaveAttribute("href", FAILED_RUN);

    const working = await openTodo(page, "Rec001");
    await expect(working.getByRole("img", { name: "Working" })).toHaveText(
      "Working"
    );

    const pending = await openTodo(page, "Rec006");
    await expect(pending.getByRole("img", { name: "Pending" })).toBeVisible();
    await expect(pending.getByRole("link", { name: "Open run" })).toHaveCount(
      0
    );
    await expect(pending.getByRole("button", { name: HISTORY })).toHaveCount(0);

    const long = await openTodo(page, "Rec009");
    const narrowCard = long.locator(CARD);
    await long.evaluate((node) => {
      node.style.maxWidth = "264px";
    });
    const longName = narrowCard.getByText(
      "MarinaPapadopoulosInfrastructureCaptain"
    );
    await expect(narrowCard).toHaveCSS("width", "264px");
    await expect
      .poll(() =>
        longName.evaluate((node) => node.scrollWidth > node.clientWidth)
      )
      .toBe(true);
    await expect
      .poll(() => narrowCard.evaluate((node) => node.scrollWidth))
      .toBe(264);
    const provider = narrowCard
      .locator(CONTEXT)
      .getByText("Capy", { exact: true })
      .locator("..");
    await expect
      .poll(() =>
        provider.evaluate((node) => node.scrollWidth <= node.clientWidth)
      )
      .toBe(true);
    await expect(narrowCard.getByText("· Captain")).toBeVisible();
    await expect(
      narrowCard.getByRole("img", { name: "Delivery unconfirmed" })
    ).toBeVisible();

    await long.screenshot({
      path: info.outputPath(`agent-card-narrow-${theme}.png`),
    });
    await long.evaluate((node) => {
      node.style.removeProperty("max-width");
    });

    const sparse = await openTodo(page, "Rec010");
    await expect(
      sparse.getByRole("link", { name: "Open Agent" })
    ).toBeVisible();
    await expect(sparse.locator(CONTEXT)).toHaveCount(0);
    await expect(sparse.getByText("Picked by hand")).toBeVisible();

    const empty = await openTodo(page, "Rec008");
    await expect(empty.locator(CARD)).toHaveCount(0);
    await expect(
      empty.getByRole("button", { name: "Pick an agent" })
    ).toBeVisible();
  });
}
