import assert from "node:assert/strict";
import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "../design-test";
import { expectHydrated } from "../hydration";

const STEPS = /(Working|Worked) for/;
const AGENT_PICKER = /^Agent:/;
const PR_TITLE = /Rename billing webhook handler/;
const STEP_SUMMARY = /ran 2 commands, edited 1 file/i;
const LONG_TITLE = /^Publish desktop release 0.42/;
const ROW_SELECTOR = "[data-section] li > button";

const open = async (page: Page, state: string, theme: "light" | "dark") => {
  await page.emulateMedia({ colorScheme: theme });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/dev/agents?state=${state}`);
  await expect(page.getByRole("navigation", { name: "Apps" })).toBeVisible();
  await expectHydrated(page.getByRole("navigation", { name: "Apps" }));
};

const visibleBox = async (locator: Locator) => {
  const box = await locator.boundingBox();
  assert(box !== null);
  return box;
};

const rowBoxes = (page: Page, scope: string) =>
  page.locator(`${scope} ${ROW_SELECTOR}`).evaluateAll((rows) =>
    rows.map((row) => {
      const box = row.getBoundingClientRect();
      return { height: box.height, left: box.left, width: box.width };
    })
  );

for (const theme of ["light", "dark"] as const) {
  test(`run list: triage stays visible and History starts collapsed · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "review", theme);
    const sidebar = page.getByRole("complementary", {
      name: "Agents navigation",
    });
    await expect(sidebar.getByRole("heading", { level: 2 })).toHaveText([
      "Needs you1",
      "Running1",
      "Recent",
      "History",
    ]);
    const historyToggle = sidebar.getByRole("button", { name: "History" });
    const history = sidebar.getByRole("list", { name: "History" });
    const recent = sidebar.getByRole("list", { name: "Recent" });
    await expect(historyToggle).toHaveAttribute("aria-expanded", "false");
    await expect(history).toHaveCount(0);
    await expect(recent.locator("[data-run]")).toHaveCount(5);
    await expect(
      sidebar.getByRole("list", { name: "Needs you" }).locator("[data-mark]")
    ).toHaveAttribute("data-mark", "needs");
    await expect(recent.locator("[data-mark]")).toHaveAttribute(
      "data-mark",
      "failed"
    );
    await page.screenshot({ path: info.outputPath(`list-${theme}.png`) });

    await historyToggle.focus();
    await page.keyboard.press("Enter");
    await expect(historyToggle).toHaveAttribute("aria-expanded", "true");
    const archived = history.getByRole("button", {
      name: "Audit unused exports",
      exact: false,
    });
    await expect(archived).toBeVisible();

    await sidebar.getByRole("button", { name: "Filter runs" }).click();
    const filter = sidebar.getByPlaceholder("Filter runs");
    await filter.fill("does not match");
    await expect(sidebar.getByText("No matching runs.")).toBeVisible();
    await filter.press("Escape");
    await expect(historyToggle).toHaveAttribute("aria-expanded", "true");
    await historyToggle.click();
    await expect(history).toHaveCount(0);

    await sidebar.getByRole("button", { name: "Filter runs" }).click();
    await filter.fill("audit unused");
    await expect(history.locator("[data-run]")).toHaveCount(1);
    await archived.click();
    await expect(archived).toHaveAttribute("aria-current", "true");
    await filter.press("Escape");
    await expect(historyToggle).toHaveAttribute("aria-expanded", "false");
    await expect(
      page.getByRole("heading", { name: "Audit unused exports" })
    ).toBeVisible();
  });

  test(`new run: the canvas starts with the prompt, with history in the sidebar · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "new-run", theme);
    const canvas = page.getByRole("region", { name: "New run composer" });
    const sidebar = page.getByRole("complementary", {
      name: "Agents navigation",
    });
    const composer = canvas.locator("[data-composer-card]");
    const heading = canvas.getByRole("heading", {
      name: "What should we work on?",
    });
    const backdrop = canvas.locator("[data-design=new-tab-backdrop]");
    const prompt = composer.getByRole("textbox", { name: "Prompt" });
    const agent = composer.getByRole("button", { name: AGENT_PICKER });
    const start = composer.getByRole("button", { name: "Start run" });
    const panel = page.getByRole("main");
    await expect(
      panel.getByRole("heading", { name: "New run", exact: true })
    ).toHaveCount(0);
    await expect(backdrop.locator("canvas")).toBeVisible();
    await expect(heading).toBeVisible();
    await expect(prompt).toBeFocused();
    await expect(start).toBeDisabled();
    await expect(agent).toBeVisible();
    const frame = await visibleBox(canvas);
    expect(frame.y - (await visibleBox(panel)).y).toBeLessThanOrEqual(1);
    const card = await visibleBox(composer);
    expect(card.width).toBe(720);
    expect(card.x + card.width / 2).toBeCloseTo(frame.x + frame.width / 2);
    expect(card.y).toBeGreaterThan(frame.y + frame.height / 4);
    expect((await visibleBox(agent)).y).toBeGreaterThan(
      (await visibleBox(prompt)).y
    );
    await page.screenshot({ path: info.outputPath(`new-run-${theme}.png`) });

    await prompt.fill("Bump effect and fix types");
    await prompt.press("Shift+Enter");
    await expect(prompt).toHaveValue("Bump effect and fix types\n");
    await expect(start).toBeEnabled();
    await prompt.fill("Bump effect and fix types\n".repeat(6));
    expect((await visibleBox(composer)).y).toBe(card.y);
    await agent.click();
    await expect(
      page.getByRole("listbox", { name: "Agents" }).getByRole("option")
    ).not.toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`picker-${theme}.png`) });
    await page.keyboard.press("Escape");

    const recent = sidebar.getByRole("list", { name: "Recent" });
    const latestRun = recent.getByRole("button").first();
    await latestRun.click();
    await expect(canvas).toHaveCount(0);
    await expect(latestRun).toHaveAttribute("aria-current", "true");
    await sidebar.getByRole("button", { name: "New run" }).click();
    await expect(prompt).toBeFocused();
    await expect(prompt).toBeEmpty();
  });

  test(`new run: the composer fits a narrow pane · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "new-run", theme);
    await page.setViewportSize({ width: 390, height: 640 });
    const canvas = page.getByRole("region", { name: "New run composer" });
    const composer = canvas.locator("[data-composer-card]");
    const start = composer.getByRole("button", { name: "Start run" });
    await expect(start).toBeInViewport();
    const card = await visibleBox(composer);
    const action = await visibleBox(start);
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(390);
    expect(action.x + action.width).toBeLessThan(card.x + card.width);
    await page.screenshot({
      path: info.outputPath(`new-run-narrow-${theme}.png`),
    });
  });

  test(`new run: an offline Mac queues in the app · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "mac-offline", theme);
    const notice = page.locator("[data-route-notice=Offline]");
    await expect(notice).toContainText(
      "Charlie's MacBook is offline. The run starts when it's back."
    );
    await expect(
      notice.getByRole("button", { name: "Use routine" })
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`mac-offline-${theme}.png`),
    });
    await notice.getByRole("button", { name: "Use routine" }).click();
    await expect(notice).toHaveCount(0);
  });

  test(`new run: the browser hands an offline plan to the vendor · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "browser-fallback", theme);
    const notice = page.locator("[data-route-notice=Browser]");
    await expect(
      notice.getByRole("link", { name: "Open in Claude Code ↗" })
    ).toHaveAttribute("href", "https://claude.ai/code");
    await page.screenshot({
      path: info.outputPath(`browser-fallback-${theme}.png`),
    });
  });

  test(`run card: a link-only run waits for its pull request · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?run=link");
    const card = page.locator("[data-run-link]");
    await expect(card).toContainText("Working in Claude Code");
    await expect(card).toContainText("Waiting for its pull request");
    await expect(
      card.getByRole("link", { name: "Open in Claude Code ↗" })
    ).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`run-link-${theme}.png`) });
  });

  test(`open run: details panel shows API facts and toggles · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "review", theme);
    const pane = page.getByRole("complementary", { name: "Run details" });
    await expect(pane).toContainText("Idle");
    await expect(pane).toContainText("Devin");
    await expect(pane).toContainText("acme/api");
    await expect(pane).toContainText("Started from");
    await expect(pane.getByRole("link", { name: PR_TITLE })).toHaveAttribute(
      "href",
      "https://github.com/acme/web/pull/412"
    );
    await expect(pane.getByRole("region", { name: "Steps" })).toContainText(
      STEP_SUMMARY
    );
    await expect(page.locator("[data-milestone]")).toContainText(
      "Opened pull request #412 Rename billing webhook handler"
    );
    await page.screenshot({ path: info.outputPath(`open-run-${theme}.png`) });
    const toggle = page.getByRole("button", { name: "Side pane" });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(pane).toHaveCount(0);
    await toggle.click();
    await expect(pane).toBeVisible();
  });

  test(`needs you: answering folds the answer · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "needs-you", theme);
    const card = page.getByRole("region", { name: "Question" });
    await expect(card).toContainText("Devin needs you");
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
    await expect(
      page.getByRole("list", { name: "Needs you" }).locator("[data-run]")
    ).toHaveCount(0);
  });

  test(`failed: real reason, long title, Run again and Edit prompt · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "failed", theme);
    await expect(page.locator("[data-run-failed]")).toContainText(
      "AWS credentials expired during upload."
    );
    const title = page.getByRole("heading", {
      level: 2,
      name: LONG_TITLE,
    });
    const box = await title.boundingBox();
    expect(box?.height).toBeLessThanOrEqual(24);
    await expect(page.locator("[data-run-status]").first()).toContainText(
      "Failed"
    );
    const ended = page.locator("[data-run-ended]");
    await expect(
      ended.getByRole("button", { name: "Run again" })
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Message the agent" })
    ).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`failed-${theme}.png`) });
    await ended.getByRole("button", { name: "Edit prompt" }).click();
    await expect(page.getByRole("textbox", { name: "Prompt" })).toHaveValue(
      LONG_TITLE
    );
  });

  test(`empty: no runs yet beside New run · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "empty", theme);
    await expect(page.locator("[data-runs-empty]")).toContainText(
      "No runs yet"
    );
    await page.screenshot({ path: info.outputPath(`empty-${theme}.png`) });
  });

  test(`skeleton: placeholder rows match loaded row geometry · ${theme}`, async ({
    page,
  }, info) => {
    await open(page, "loading", theme);
    const skeleton = page.getByRole("status", { name: "Loading runs" });
    await expect(skeleton).toBeVisible();
    await page.screenshot({ path: info.outputPath(`skeleton-${theme}.png`) });
    const placeholder = await rowBoxes(page, "[data-runs-skeleton]");
    await open(page, "review", theme);
    const loaded = await rowBoxes(page, "[aria-label='Agents navigation']");
    expect(placeholder.length).toBeGreaterThan(0);
    expect(placeholder[0]).toEqual(loaded[0]);
    expect(new Set(placeholder.map((row) => row.height))).toEqual(
      new Set([28])
    );
  });

  test(`streaming: text and output arrive live · ${theme}`, async ({
    page,
  }) => {
    await open(page, "streaming", theme);
    const trigger = page.getByRole("button", { name: STEPS }).first();
    await expect(trigger).toBeVisible();
    await expect(page.getByText("Queued for Capy")).toBeVisible();
    await expect(page.locator("[data-live-step]")).toContainText(
      "bun test invite"
    );
    await expect(page.getByRole("log")).toContainText("Both tests pass.");
    await expect(page.locator("[data-caret]")).toBeVisible();
    await trigger.click();
    await expect(page.getByText("apps/server/src/invites.ts")).toBeVisible();
  });

  test(`done: the run has ended · ${theme}`, async ({ page }) => {
    await open(page, "done", theme);
    await expect(
      page.getByRole("button", { name: STEPS }).first()
    ).toContainText("Worked for");
    await expect(page.locator("[data-run-ended]")).toContainText(
      "This run has ended"
    );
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
    await expect(page.locator("[data-usage]")).toHaveText(
      "Claude Opus 5.5 · $0.01"
    );
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    const file = log.locator('[data-file-path="~/.capy/work/poem.py"]');
    await expect(file).toHaveText("poem.py");
    await file.click();
    await expect(file).toHaveAccessibleName("Copied ~/.capy/work/poem.py");
  });

  test(`streaming: replies that land while scrolled up sit under a New line · ${theme}`, async ({
    page,
  }) => {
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
  });

  test(`composer: Enter sends, Shift+Enter adds a line · ${theme}`, async ({
    page,
  }) => {
    await open(page, "needs-you", theme);
    const field = page.getByRole("textbox", { name: "Message the agent" });
    await field.click();
    await field.pressSequentially("check the resend path");
    await page.keyboard.press("Shift+Enter");
    await field.pressSequentially("and the tests");
    await expect(field).toHaveValue("check the resend path\nand the tests");
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("");
    await expect(page.getByRole("log")).toContainText(
      "check the resend path\nand the tests"
    );
  });

  test(`stop: cancelling ends the run · ${theme}`, async ({ page }, info) => {
    await open(page, "needs-you", theme);
    await page.getByRole("button", { name: "Stop" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel run" })
      .click();
    await expect(page.locator("[data-run-ended]")).toBeVisible();
    await expect(page.locator("[data-milestone]")).toContainText(
      "Run cancelled"
    );
    await page.getByRole("button", { name: "Run actions" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Cancel run" })
    ).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    const card = page.getByRole("region", { name: "Question" });
    await expect(card).toContainText("Not answered");
    await page.keyboard.press("1");
    await expect(card.getByRole("button", { pressed: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`cancelled-${theme}.png`) });
  });
}
