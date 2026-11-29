import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

const BOARD_SHOTS = join(import.meta.dirname, "../test-results/brain");

const TRIGGERS_API = /\/v1\/triggers/;
const OFF_TITLE = /^Triggers aren’t on for .+ yet\.$/;

const featuresWith = (page: Page, triggers: boolean) =>
  page.route("**/v1/features", async (route) => {
    const response = await route.fetch();
    const features: Record<string, boolean> = await response.json();
    await route.fulfill({ json: { ...features, triggers } });
  });

const triggerCalls = (page: Page) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (TRIGGERS_API.test(new URL(request.url()).pathname)) {
      calls.push(request.url());
    }
  });
  return calls;
};

const offState = (page: Page) => page.locator('[data-design="triggers-off"]');

for (const theme of ["light", "dark"] as const) {
  test(`with triggers off the page says so and asks nothing of the triggers API · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await featuresWith(page, false);
    await page.goto("/settings/profile");
    await expect(page.getByRole("link", { name: "Triggers" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const calls = triggerCalls(page);

    await page.getByRole("link", { name: "Triggers" }).click();

    await expect(offState(page).getByRole("heading")).toHaveText(OFF_TITLE);
    await expect(
      offState(page).getByText("We’ll let you know when they are.")
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "New trigger" })).toHaveCount(
      0
    );
    await expect(page.getByRole("link", { name: "History" })).toHaveCount(0);
    await page.waitForLoadState("networkidle");
    expect(calls).toEqual([]);
    await page.screenshot({
      path: join(BOARD_SHOTS, `6HR-0-off-${theme}.png`),
    });
  });
}

test("with triggers off the history and editor routes show the off state and load no runs", async ({
  page,
}) => {
  await featuresWith(page, false);
  const calls = triggerCalls(page);
  for (const path of ["/settings/triggers/history", "/settings/triggers/new"]) {
    await page.goto(path);
    await expect(offState(page)).toBeVisible();
    await expect(page.locator('[data-design="trigger-editor"]')).toHaveCount(0);
  }
  await page.waitForLoadState("networkidle");
  expect(calls.filter((url) => url.includes("/v1/triggers/"))).toEqual([]);
});

for (const theme of ["light", "dark"] as const) {
  test(`with triggers on and no rules the table says so with zero counts · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await featuresWith(page, true);
    await page.goto("/settings/triggers");
    await page.evaluate(async () => {
      const triggers: { id: string }[] = await (
        await fetch("/v1/triggers", { credentials: "include" })
      ).json();
      await Promise.all(
        triggers.map(({ id }) =>
          fetch(`/v1/triggers/${id}`, {
            method: "DELETE",
            credentials: "include",
          })
        )
      );
    });
    await page.reload();

    const table = page.locator('[data-design="triggers-table"]');
    await expect(table.getByText("No triggers yet")).toBeVisible();
    await expect(
      table.getByText(
        "A trigger runs an agent when a message arrives or on a schedule."
      )
    ).toBeVisible();
    for (const tab of ["All", "Team", "Just you"]) {
      await expect(page.getByRole("tab", { name: `${tab} 0` })).toBeVisible();
    }
    await expect(
      page.getByRole("button", { name: "New trigger" })
    ).toBeVisible();
    await expect(offState(page)).toHaveCount(0);
    await page.screenshot({
      path: join(BOARD_SHOTS, `6TK-0-empty-${theme}.png`),
    });
  });
}

const gate = (page: Page) => page.locator('[data-design="triggers-gate"]');

const triggersTable = (page: Page) =>
  page.locator('[data-design="triggers-table"]');

for (const theme of ["light", "dark"] as const) {
  test(`while features load the page shows the settings skeleton, not a blank pane · ${theme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route("**/v1/features", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/settings/triggers");
    await expect(gate(page).getByRole("status")).toHaveText("Loading triggers");
    await page.screenshot({
      path: join(BOARD_SHOTS, `gate-loading-${theme}.png`),
    });
    release();
    await expect(gate(page)).toHaveCount(0);
    await expect(triggersTable(page)).toBeVisible();
  });

  test(`when features fail the page says so and Try again recovers · ${theme}`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ colorScheme: theme });
    let failing = true;
    await page.route("**/v1/features", (route) =>
      failing ? route.fulfill({ status: 500, json: {} }) : route.continue()
    );
    await page.goto("/settings/triggers");
    await expect(gate(page).getByText("Couldn't load triggers")).toBeVisible({
      timeout: 30_000,
    });
    await page.screenshot({
      path: join(BOARD_SHOTS, `gate-error-${theme}.png`),
    });
    failing = false;
    await gate(page).getByRole("button", { name: "Try again" }).click();
    await expect(triggersTable(page)).toBeVisible();
  });
}
