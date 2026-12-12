import { expect, type Page, test } from "@playwright/test";
import { openRun, prepareAgentChat, runCard } from "../agent-chat";
import { composer, message, threadPane } from "../chat";
import { disconnectSlack, openGeneral, SLACK_CONTROL } from "../slack";
import { toasts } from "../support";

const RUN = Date.now().toString(36);
const RUN_TIMEOUT_MS = 60_000;
const INSTANT_MS = 1500;
const PEOPLE_REPLIES = 12;
const SHORT_VIEWPORT = { width: 1280, height: 520 };
const FULL_VIEWPORT = { width: 1440, height: 1000 };
const STARTED_IN = /^Started by .+ in /;
const AGENTS_URL = /\/w\/agents/;
const RUN_MENTION = /tidy the dashboard/;
const RUN_LINK = /\/w\/agents\?run=arun_/;
const REPLIES = /^\d+ replies$/;
const SHOTS = process.env.E2E_SHOTS_DIR;

let workspaceId = "";

const shot = async (page: Page, name: string) => {
  if (SHOTS !== undefined) {
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

test.describe.configure({ mode: "serial", timeout: 240_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  workspaceId = await prepareAgentChat(browser);
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("Tab, Shift+Tab and Enter post the prompt and start a run in its thread, which can be steered, pinned and stopped", async ({
  page,
}) => {
  const box = await openGeneral(page, workspaceId);
  const prompt = `tidy the dashboard filters? ${RUN}`;
  await box.click();
  await box.pressSequentially(prompt);
  const frame = page.locator("[data-composer]").last();
  const height = (await frame.boundingBox())?.height;
  await expect(page.getByRole("button", { name: "Emoji" })).toBeVisible();
  await shot(page, "0-message-mode");

  await box.press("Tab");
  const submit = page.locator("[data-agent-picks]");
  await expect(submit).toContainText("Scripted");

  await expect(page.getByRole("button", { name: "Emoji" })).toHaveCount(0);
  await expect(page.getByText("posts as you")).toHaveCount(0);
  expect((await frame.boundingBox())?.height).toBe(height);
  await shot(page, "1-agent-mode");

  await box.press("Shift+Tab");
  const agents = page.getByRole("listbox", { name: "Agents" });
  await expect(agents).toBeVisible();
  await expect(agents.getByRole("option", { selected: true })).toContainText(
    "Scripted"
  );
  await shot(page, "2-agent-list");
  await box.press("ArrowRight");
  const projects = page.getByRole("listbox", { name: "Scripted projects" });
  await expect(projects.getByRole("option")).toHaveCount(2);
  await box.press("ArrowDown");
  await expect(
    projects.getByRole("option", { name: "acme/docs", selected: true })
  ).toBeVisible();
  await shot(page, "2b-agent-projects");
  await box.press("Enter");
  await expect(agents).toHaveCount(0);
  const project = page.locator("[data-agent-project]");
  await expect(project).toHaveText("acme/docs");
  await project.click();
  await expect(
    projects.getByRole("option", { name: "acme/docs", selected: true })
  ).toBeVisible();
  await expect(agents).toHaveCount(0);
  await shot(page, "2c-project-chip");
  await box.press("Escape");
  await expect(projects).toHaveCount(0);
  await expect(project).toHaveText("acme/docs");
  await expect(box).toHaveText(prompt);

  await box.press("Enter");
  const row = page.getByRole("article").filter({ hasText: prompt }).first();
  await expect(
    row.locator("[data-run-starting], [data-run-card]").first()
  ).toBeVisible({ timeout: INSTANT_MS });
  await shot(page, "3a-starting");
  await expect(submit).toHaveCount(0);
  const card = runCard(row);
  await expect(card).toHaveCount(1, { timeout: RUN_TIMEOUT_MS });
  await expect(card).toContainText("Read README.md", {
    timeout: RUN_TIMEOUT_MS,
  });
  await expect(card).toContainText("Should I open a pull request?", {
    timeout: RUN_TIMEOUT_MS,
  });
  await expect(card).toContainText("Needs you");
  await expect(card.locator("[data-run-answer]")).toHaveText(["1Yes", "2No"]);
  await shot(page, "3-run-card");

  const viewRun = openRun(card);
  await expect(viewRun).toHaveAttribute("href", RUN_LINK);
  await viewRun.hover();
  await shot(page, "3c-view-run");
  await viewRun.click();
  await expect(page).not.toHaveURL(AGENTS_URL);
  const runTitle = page.locator("[data-pane-title]", {
    hasText: "tidy the dashboard",
  });
  await expect(runTitle).toBeVisible();
  await expect(
    page.locator("[data-pane-title]", { hasText: "Thread" })
  ).toHaveCount(0);
  await page
    .locator("section")
    .filter({ has: runTitle })
    .last()
    .getByRole("button", { name: "Close pane" })
    .click();
  await expect(runTitle).toHaveCount(0);

  await row.hover();
  await row.getByRole("link", { name: "Reply to thread" }).click();
  const pane = threadPane(page);
  const reply = composer(page, "Reply…");
  await expect(
    pane.getByText("Reply to Scripted", { exact: true })
  ).toBeVisible();
  await expect(pane.getByText("Steer the run…")).toBeVisible();
  await expect(pane.getByText("Open in Avazal")).toHaveCount(0);
  await reply.click();
  await reply.pressSequentially("yes, open one against which branch?");
  await reply.press("Enter");
  await expect(reply).toHaveText("");
  await expect(
    message(pane, "yes, open one against which branch?")
  ).toBeVisible({ timeout: INSTANT_MS });
  await expect(card.locator("[data-run-activity]")).toBeVisible({
    timeout: INSTANT_MS,
  });
  await shot(page, "3b-thinking");

  await reply.press("Tab");
  await expect(
    pane.getByText("Reply to Scripted", { exact: true })
  ).toHaveCount(0);
  for (const index of Array.from({ length: PEOPLE_REPLIES }, (_, i) => i)) {
    await reply.pressSequentially(`note ${index} ${RUN}`);
    await reply.press("Enter");
    await expect(message(pane, `note ${index} ${RUN}`)).toBeVisible();
  }

  await page.setViewportSize(SHORT_VIEWPORT);
  await pane.getByRole("article").first().hover();
  await page.mouse.wheel(0, SHORT_VIEWPORT.height * 4);
  const bar = pane.locator("[data-run-bar]");
  await expect(bar).toBeVisible();
  await shot(page, "4-pinned-bar");

  await bar.getByRole("button", { name: "Stop" }).click();
  await expect(bar).toHaveCount(0, { timeout: RUN_TIMEOUT_MS });
  await expect(card).toContainText("Cancelled", { timeout: RUN_TIMEOUT_MS });
  await expect(openRun(card)).toBeVisible();
  await shot(page, "5-cancelled");

  await page.setViewportSize(FULL_VIEWPORT);
  const runId = await card.getAttribute("data-run-card");
  await box.click();
  await box.pressSequentially(
    `status https://www.avazal.com/agents?run=${runId} `
  );
  await box.press("Enter");
  const chip = page
    .locator(`[data-object="Run"][data-run-state="cancelled"]`)
    .last();
  await expect(chip).toBeVisible({ timeout: RUN_TIMEOUT_MS });
  const notices = toasts(page).filter({ hasText: prompt });
  for (let count = await notices.count(); count > 0; count--) {
    await notices.first().getByRole("button", { name: "Dismiss" }).click();
    await expect(notices).toHaveCount(count - 1);
  }
  await chip.hover();
  await expect(page.getByText(STARTED_IN)).toBeVisible();
  await shot(page, "6-run-chip-hover");

  await page.mouse.move(0, 0);
  await chip.focus();
  await page.keyboard.press("Space");
  await expect(page).not.toHaveURL(AGENTS_URL);
  await expect(page.getByText("Started by").first()).toBeVisible();
  await expect(
    page.locator("[data-pane-title]", { hasText: "tidy the dashboard" })
  ).toBeVisible();
  await expect(
    page.locator("[data-pane-title]", { hasText: "Agents" })
  ).toHaveCount(0);
  await shot(page, "7-run-chip-space");

  await box.click();
  await box.pressSequentially("@tidy");
  await expect(page.getByText("Agent runs", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("option", { name: RUN_MENTION }).first()
  ).toBeVisible();
  await shot(page, "8-run-mention");
  await box.press("Escape");
  for (const _ of "@tidy") {
    await box.press("Backspace");
  }

  const viewThread = row.getByRole("link").filter({ hasText: "View thread" });
  await viewThread.getByText(REPLIES).hover();
  await expect(viewThread.getByText("View thread")).toBeVisible();
  await expect(row.getByText("View run")).toHaveCount(0);
  await shot(page, "9-view-thread-with-replies");
});
