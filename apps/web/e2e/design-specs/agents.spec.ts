import { expect, type Page } from "@playwright/test";
import { test } from "../design-test";
import { expectHydrated } from "../hydration";

const STEPS = /(Working|Worked) for/;

const open = async (page: Page, state: string, theme: "light" | "dark") => {
  await page.emulateMedia({ colorScheme: theme });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/dev/agents?state=${state}`);
  await expect(page.getByRole("navigation", { name: "Apps" })).toBeVisible();
  await expectHydrated(page.getByRole("navigation", { name: "Apps" }));
};

for (const theme of ["light", "dark"] as const) {
  test(`needs you: answering folds the answer · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "needs-you", theme);
    const card = page.getByRole("region", { name: "Question" });
    await expect(card).toContainText(
      "Should invite emails match case-insensitively?"
    );
    await expect(page.getByText("1 to fix")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`needs-you-${theme}.png`) });
    await page.keyboard.press("1");
    await expect(card).toContainText("Answered by Charlie");
    await expect(card.getByRole("button", { pressed: true })).toContainText(
      "No, match the exact address"
    );
    await page.screenshot({ path: info.outputPath(`answered-${theme}.png`) });
  });

  test(`streaming: text and output arrive live · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "streaming", theme);
    const trigger = page.getByRole("button", { name: STEPS }).first();
    await expect(trigger).toBeVisible();
    await expect(page.getByText("Queued for Capy")).toBeVisible();
    await expect(page.locator("[data-live-step]")).toContainText(
      "bun test invite"
    );
    await page.screenshot({ path: info.outputPath(`streaming-${theme}.png`) });
    await expect(page.getByRole("log")).toContainText("Both tests pass.");
    await expect(page.locator("[data-caret]")).toBeVisible();
    await trigger.click();
    await expect(page.getByText("apps/server/src/invites.ts")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`expanded-${theme}.png`) });
  });

  test(`empty: offers to start a run · ${theme}`, async ({ page }, info) => {
    await open(page, "empty", theme);
    await expect(
      page.getByRole("heading", { name: "Start a run" })
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath(`empty-${theme}.png`) });
  });

  test(`done: the run has ended · ${theme}`, async ({ page }, info) => {
    await open(page, "done", theme);
    await expect(
      page.getByRole("button", { name: STEPS }).first()
    ).toContainText("Worked for");
    await expect(page.getByPlaceholder("This run has ended")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`done-${theme}.png`) });
  });
}
