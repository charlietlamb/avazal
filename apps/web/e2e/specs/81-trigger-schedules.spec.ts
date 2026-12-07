import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
import { clearTriggers } from "../trigger-seed";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");

const LONDON = "Europe/London";

const LIST_URL = /\/w\/settings\/triggers$/;

const TRIGGER_LIST = /\/v1\/triggers$/;

const FRIDAY_AT_FOUR = /^Fri \d{1,2} [A-Z][a-z]{2}, 4:00 PM$/;

const removeSharedKeys = async (page: Page) => {
  const keys: { id: string; shared: boolean }[] = await (
    await page.request.get("/v1/agents/connections")
  ).json();
  await Promise.all(
    keys
      .filter(({ shared }) => shared)
      .map(({ id }) => page.request.delete(`/v1/agents/connections/${id}`))
  );
};

const editor = (page: Page) => page.locator('[data-design="trigger-editor"]');

const nextSlots = (page: Page) =>
  page.locator('[data-design="trigger-next-slots"]');

const fridaySchedule = (id: string, ownerId: string) => ({
  agent: { _tag: "Avazal" },
  enabled: true,
  id,
  lastRunAt: null,
  name: "Customer bugs, weekly",
  ownerId,
  paused: null,
  prompt: "Summarise this week's bugs.",
  routes: [],
  scope: "team",
  sensitivity: "standard",
  suggested: false,
  when: {
    sources: [{ _tag: "Schedule", at: "16:00", days: ["friday"], reads: [] }],
  },
});

const FRIDAY_ONLY = ["Monday", "Tuesday", "Wednesday", "Thursday"];

const whenChip = (page: Page) =>
  editor(page).locator('[data-design="when-chip"]');

const menuRow = (page: Page, name: string) =>
  page.getByRole("menuitem", { name: new RegExp(`^${name}`) });

const closeMenus = async (page: Page) => {
  while ((await page.getByRole("menu").count()) > 0) {
    await page.keyboard.press("Escape");
  }
};

const pickSchedule = async (
  page: Page,
  toggled: readonly string[],
  at: string
) => {
  await whenChip(page).click();
  await menuRow(page, "Schedule").click();
  await menuRow(page, "Days").click();
  for (const day of toggled) {
    await page
      .getByRole("menuitemcheckbox", { name: day, exact: true })
      .click();
  }
  await menuRow(page, "Time").click();
  await page.getByRole("menuitemcheckbox", { name: at, exact: true }).click();
  await closeMenus(page);
};

test.use({ timezoneId: LONDON });

for (const theme of ["light", "dark"] as const) {
  test(`the When menu adds a schedule with days, time, zone and reads · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/w/settings/triggers/new");
    const form = editor(page);
    await form.getByLabel("Name").fill("Customer bugs, weekly");
    await expect(form.getByText("Reads", { exact: true })).toHaveCount(0);

    await pickSchedule(page, FRIDAY_ONLY, "4:00 PM");
    await expect(whenChip(page)).toContainText("4:00 PM");
    await expect(form.getByText("Filters", { exact: true })).toHaveCount(0);
    await expect(nextSlots(page)).toContainText("Next");
    await expect(nextSlots(page).getByText(FRIDAY_AT_FOUR)).toHaveCount(3);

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

    await whenChip(page).click();
    await menuRow(page, "Schedule").click();
    await menuRow(page, "Remove schedule").click();
    await closeMenus(page);
    await expect(whenChip(page)).toHaveText("Add a trigger");
    await expect(form.getByText("Reads", { exact: true })).toHaveCount(0);
    await expect(nextSlots(page)).toHaveCount(0);
  });
}

test("a schedule shows its zone and next runs only on the viewer's own rule", async ({
  page,
}) => {
  await page.goto("/w/settings/triggers");
  const { user }: { user: { id: string } } = await (
    await page.request.get("/api/auth/get-session")
  ).json();
  await page.route(TRIGGER_LIST, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: [
            fridaySchedule("trg_mine", user.id),
            fridaySchedule("trg_teammate", "u_teammate"),
          ],
        })
      : route.fallback()
  );

  await page.goto("/w/settings/triggers/trg_mine?detailed=true");
  await expect(whenChip(page)).toContainText("4:00 PM");
  await expect(nextSlots(page).getByText(FRIDAY_AT_FOUR)).toHaveCount(3);

  await page.goto("/w/settings/triggers/trg_teammate?detailed=true");
  await expect(whenChip(page)).toContainText("4:00 PM");
  await expect(nextSlots(page)).toHaveCount(0);
});

test("a schedule saves and reopens with its days, time and next runs", async ({
  page,
}) => {
  await page.goto("/w/settings/triggers/new");
  await ensureFakeKey(page);
  await page.reload();
  const form = editor(page);
  const name = `Weekly bugs ${Date.now()}`;
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Prompt").fill("Summarise this week's bugs.");
  await pickSchedule(page, FRIDAY_ONLY, "4:00 PM");
  await form.getByRole("button", { name: "Agent" }).click();
  await page.getByRole("menuitem", { name: "Scripted" }).first().click();
  await form.getByRole("button", { name: "Save" }).click();

  await expect(page).toHaveURL(LIST_URL);
  await page.getByRole("button", { name: `Open ${name}` }).click();
  await page.getByRole("button", { name: `${name} actions` }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(page.locator('[data-design="trigger-composer"]')).toBeVisible();
  await page.goto(`${page.url()}?detailed=true`);
  await expect(whenChip(page)).toContainText("4:00 PM");
  await whenChip(page).click();
  await menuRow(page, "Schedule").click();
  await menuRow(page, "Days").click();
  await expect(
    page.getByRole("menuitemcheckbox", { name: "Friday", exact: true })
  ).toBeChecked();
  await expect(
    page.getByRole("menuitemcheckbox", { name: "Monday", exact: true })
  ).not.toBeChecked();
  await closeMenus(page);
  await expect(nextSlots(page).getByText(FRIDAY_AT_FOUR)).toHaveCount(3);
});

test("the scope hint explains who can make team triggers", async ({ page }) => {
  await page.goto("/w/settings/triggers/new");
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
  await page.goto("/w/settings/triggers/new");
  await clearTriggers(page);
  await removeSharedKeys(page);
  await ensureFakeKey(page);
  await page.reload();
  const form = editor(page);
  await form.getByLabel("Name").fill("Weekly bugs");
  await form.getByLabel("Prompt").fill("Summarise this week's bugs.");
  await pickSchedule(page, [], "9:00 AM");
  await form.getByRole("button", { name: "Agent" }).click();
  await page.getByRole("menuitem", { name: "Scripted" }).first().click();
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
