import { expect, type Page, test } from "@playwright/test";

const LIST_URL = /\/settings\/triggers$/;
const BUGS = /Bugs to Claude Code/;
const HIGH_BUG = /High Bug/;
const CUSTOMER_QUESTIONS = /Customer questions/;

const resetTriggers = (page: Page) =>
  page.evaluate(async () => {
    const triggers = (await (
      await fetch("/v1/triggers", { credentials: "include" })
    ).json()) as { id: string }[];
    await Promise.all(
      triggers.map(({ id }) =>
        fetch(`/v1/triggers/${id}`, {
          method: "DELETE",
          credentials: "include",
        })
      )
    );
    const keys = (await (
      await fetch("/v1/agents/credentials", { credentials: "include" })
    ).json()) as { harness: string }[];
    if (!keys.some(({ harness }) => harness === "fake")) {
      await fetch("/v1/agents/credentials", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "fake_e2e_key_1234", shared: false }),
      });
    }
  });

const openTriggers = async (page: Page) => {
  await page.goto("/settings/triggers");
  await resetTriggers(page);
  await page.reload();
};

const table = (page: Page) => page.locator('[data-design="triggers-table"]');

for (const theme of ["light", "dark"] as const) {
  test(`empty state Use opens a prefilled editor and saves a trigger · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openTriggers(page);

    const templates = page.locator('[data-design="triggers-templates"]');
    await expect(templates.getByText("Start from a template")).toBeVisible();
    await expect(templates.getByText("Bugs to Claude Code")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`empty-${theme}.png`) });

    await templates
      .getByRole("row", { name: BUGS })
      .getByRole("link", { name: "Use" })
      .click();
    const editor = page.locator('[data-design="trigger-editor"]');
    await expect(editor.getByLabel("Name")).toHaveValue("Bugs to Claude Code");
    await expect(editor.getByLabel("Prompt")).toHaveValue(
      "Find the cause and open a draft PR."
    );
    await expect(editor.getByRole("button", { name: HIGH_BUG })).toBeVisible();

    await editor.getByRole("button", { name: "Agent" }).click();
    await page.getByRole("menuitem", { name: "Scripted" }).click();
    await page.screenshot({ path: info.outputPath(`editor-${theme}.png`) });
    await editor.getByRole("button", { name: "Save" }).click();

    await expect(page).toHaveURL(LIST_URL);
    const row = table(page).getByRole("row", { name: BUGS });
    await expect(row).toBeVisible();
    await expect(table(page).getByText("Just you")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`list-${theme}.png`) });
  });
}

test("a trigger can be edited, switched off and deleted", async ({ page }) => {
  await openTriggers(page);
  await page.getByRole("button", { name: "New trigger" }).click();
  const editor = page.locator('[data-design="trigger-editor"]');
  const save = editor.getByRole("button", { name: "Save" });
  await editor.getByLabel("Name").fill("Questions");
  await expect(save).toBeDisabled();

  await editor.getByText("+ condition").click();
  await page.getByRole("menuitem", { name: "Type" }).hover();
  await page.getByRole("menuitemcheckbox", { name: "Question" }).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Agent" }).click();
  await page.getByRole("menuitem", { name: "Scripted" }).click();
  await editor.getByLabel("Prompt").fill("Draft an answer.");
  await save.click();

  await expect(page).toHaveURL(LIST_URL);
  await table(page).getByRole("link", { name: "Edit Questions" }).click();
  await editor.getByLabel("Name").fill("Customer questions");
  await save.click();
  await expect(page).toHaveURL(LIST_URL);
  const toggle = page.getByRole("switch", { name: "Customer questions on" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(
    table(page).getByRole("row", { name: CUSTOMER_QUESTIONS })
  ).toHaveAttribute("data-off", "");

  await page
    .getByRole("button", { name: "Customer questions actions" })
    .click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText("Start from a template")).toBeVisible();
});
