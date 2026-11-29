import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");

const editor = (page: Page) => page.locator('[data-design="trigger-editor"]');

for (const theme of ["light", "dark"] as const) {
  test(`the When pill switches to a schedule with days, time, zone and reads · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/settings/triggers/new");
    const form = editor(page);
    await form.getByLabel("Name").fill("Customer bugs, weekly");

    await form.getByRole("button", { name: "On a schedule" }).click();
    await expect(
      form.getByRole("button", { name: "On a schedule" })
    ).toHaveAttribute("aria-pressed", "true");
    await expect(form.getByText("+ condition")).toHaveCount(0);

    for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday"]) {
      await form.getByRole("button", { name: day }).click();
    }
    for (const day of ["Monday", "Thursday", "Saturday"]) {
      await expect(form.getByRole("button", { name: day })).toHaveAttribute(
        "aria-pressed",
        "false"
      );
    }
    await expect(form.getByRole("button", { name: "Friday" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    await form.getByRole("combobox", { name: "Time" }).click();
    await page.getByRole("option", { name: "16:00" }).click();
    await expect(form.getByRole("combobox", { name: "Time" })).toContainText(
      "16:00"
    );
    const zone = await page.evaluate(
      () => Intl.DateTimeFormat().resolvedOptions().timeZone
    );
    await expect(form.getByText(zone, { exact: true })).toBeVisible();

    await form.getByText("+ channel").click();
    const channel = page.getByRole("menuitem").first();
    const name = (await channel.innerText()).trim();
    await channel.click();
    await expect(
      form.getByRole("button", { name: `Remove #${name}` })
    ).toBeVisible();

    await page.screenshot({
      path: join(BOARD_SHOTS, `2MR-2-when-schedule-${theme}.png`),
    });

    await form.getByRole("button", { name: "A message arrives" }).click();
    await expect(form.getByText("+ condition")).toBeVisible();
    await expect(form.getByText("Reads", { exact: true })).toHaveCount(0);
    await form.getByRole("button", { name: "On a schedule" }).click();
    await expect(form.getByRole("button", { name: "Friday" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      form.getByRole("button", { name: `Remove #${name}` })
    ).toBeVisible();
  });
}

test("the scope hint explains who can make team triggers", async ({ page }) => {
  await page.goto("/settings/triggers/new");
  await expect(
    editor(page).getByText(
      "Team triggers need an admin; a connected agent also needs a team key"
    )
  ).toBeVisible();
  await expect(
    editor(page).getByRole("button", { name: "Just you" })
  ).toBeVisible();
});

test("switching to Team clears a personal key, so Save waits for a team agent", async ({
  page,
}) => {
  await page.goto("/settings/triggers/new");
  await ensureFakeKey(page);
  await page.reload();
  const form = editor(page);
  await form.getByLabel("Name").fill("Weekly bugs");
  await form.getByLabel("Prompt").fill("Summarise this week's bugs.");
  await form.getByRole("button", { name: "On a schedule" }).click();
  await form.getByRole("button", { name: "Agent" }).click();
  await page.getByRole("menuitem", { name: "Scripted" }).click();
  await expect(form.getByRole("button", { name: "Agent" })).toContainText(
    "Scripted"
  );
  await expect(form.getByRole("button", { name: "Save" })).toBeEnabled();

  await form.getByRole("button", { name: "Team" }).click();
  await expect(form.getByRole("button", { name: "Agent" })).toContainText(
    "Pick an agent"
  );
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();

  await form.getByRole("button", { name: "Just you" }).click();
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
});
