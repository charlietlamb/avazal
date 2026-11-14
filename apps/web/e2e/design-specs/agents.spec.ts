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
    await expect(page.getByPlaceholder("This run has finished")).toBeVisible();
    const log = page.getByRole("log");
    await expect(log.locator("[data-code-block]")).toContainText(
      'lines.append("and Autumn tracks it all.")'
    );
    await expect(log.locator("blockquote")).toContainText(
      "and Autumn tracks it all."
    );
    await expect(log.getByRole("listitem")).toHaveText([
      "Four lines, one seed",
      "No dependencies",
    ]);
    await expect(log).not.toContainText("```");
    await expect(log).not.toContainText("> The invoice");
    await expect(page.locator("[data-usage]")).toHaveText(
      "$0.01 · Claude Opus 5.5"
    );
    await expect(page.getByRole("button", { name: "Add context" })).toHaveCount(
      0
    );
    await page.screenshot({ path: info.outputPath(`done-${theme}.png`) });
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    const file = log.locator('[data-file-path="~/.capy/work/poem.py"]');
    await expect(file).toHaveText("poem.py");
    await file.click();
    await expect(file).toHaveAccessibleName("Copied ~/.capy/work/poem.py");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "~/.capy/work/poem.py"
    );
  });

  test(`streaming: replies that land while scrolled up sit under a New line · ${theme}`, async ({
    page,
  }, info) => {
    await page.clock.install();
    await page.clock.pauseAt(new Date());
    await open(page, "streaming", theme);
    await page.setViewportSize({ width: 1440, height: 240 });
    const log = page.getByRole("log");
    const toEnd = page.getByRole("button", { name: "Scroll to end" });
    const line = log.locator("[data-new-line]");
    await page.clock.runFor(3000);
    await log.hover();
    await page.mouse.wheel(0, -2000);
    await expect(toEnd).toBeVisible();
    await expect(line).toHaveCount(0);
    await page.clock.runFor(3000);
    await toEnd.click();
    await expect(line).toBeVisible();
    await expect(log.locator("[data-new-line] + *")).toContainText(
      "Both tests pass."
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await line.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`new-line-${theme}.png`) });
  });

  test(`scrolled up, Scroll to end returns to the latest reply · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "done", theme);
    await page.setViewportSize({ width: 1440, height: 520 });
    const toEnd = page.getByRole("button", { name: "Scroll to end" });
    await expect(toEnd).toHaveCount(0);
    await page.getByRole("log").hover();
    await page.mouse.wheel(0, -2000);
    await expect(toEnd).toBeVisible();
    await page.screenshot({ path: info.outputPath(`scrolled-${theme}.png`) });
    await toEnd.click();
    await expect(toEnd).toHaveCount(0);
    await expect(page.getByText("print(")).toBeInViewport();
  });

  test(`composer: Enter sends, Shift+Enter adds a line · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "needs-you", theme);
    const field = page.getByRole("textbox", { name: "Message the agent" });
    await field.click();
    await page.keyboard.press("Enter");
    await field.pressSequentially("check the resend path");
    await page.keyboard.press("Shift+Enter");
    await field.pressSequentially("and the tests");
    await expect(field).toHaveValue("check the resend path\nand the tests");
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("");
    await expect(page.getByRole("log")).toContainText(
      "check the resend path\nand the tests"
    );
    await page.screenshot({ path: info.outputPath(`sent-${theme}.png`) });
  });

  test(`cancelled: cancelling locks the composer · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "needs-you", theme);
    await page.getByRole("button", { name: "Run actions" }).click();
    await page.getByRole("menuitem", { name: "Cancel run" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel run" })
      .click();
    await expect(page.getByPlaceholder("This run was cancelled")).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Message the agent" })
    ).toBeDisabled();
    await page.getByRole("button", { name: "Run actions" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Cancel run" })
    ).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
    const card = page.getByRole("region", { name: "Question" });
    await expect(card).toContainText("Not answered");
    await page.keyboard.press("1");
    await expect(card.getByRole("button", { pressed: true })).toHaveCount(0);
    await expect(
      page
        .getByRole("list", { name: "Needs you" })
        .getByText("Fix invite email matching")
    ).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`cancelled-${theme}.png`) });
  });
}
