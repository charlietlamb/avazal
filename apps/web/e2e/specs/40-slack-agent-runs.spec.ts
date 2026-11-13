import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const RUN = Date.now().toString(36);
const AGENT_ID = "U0SCRIPTED";
const AGENT_NAME = "Scripted";
const SESSION_URL = "https://agents.avazal.test/runs";
const OPEN_ATTEMPT_MS = 10_000;
const LINK_TIMEOUT_MS = 60_000;
const SHOTS = process.env.E2E_SHOTS_DIR;
const EARLY_STATE = /Running|Queued|Ready for review/;
const CHAT_URL = /\/chat\?.*conversation=/;
const SCRIPTED_ANSWER = "Everything checks out.";
const CLAUDE_ID = "U0CLAUDE";
const CLAUDE_SESSION = `https://claude.ai/code/session_${RUN}`;
const CLAUDE_REPLY = "On it, following along here";

let workspaceId = "";

const agentReplies = (session: string) =>
  slackControl("/agent", {
    id: AGENT_ID,
    name: AGENT_NAME,
    reply: `On it ${SESSION_URL}/${session}`,
  });

const shot = async (page: Page, name: string) => {
  if (SHOTS !== undefined) {
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

const openGeneral = async (page: Page) => {
  await expect(async () => {
    await page.goto(`/chat?workspace=${workspaceId}`);
    await expect(sidebarLink(page, "general")).toBeVisible({
      timeout: OPEN_ATTEMPT_MS,
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await sidebarLink(page, "general").click();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
  return composer(page, "Message #general");
};

const mentionAgent = async (
  page: Page,
  box: Locator,
  text: string,
  name = AGENT_NAME
) => {
  await box.click();
  await box.pressSequentially(`@${name.slice(0, 5)}`);
  await expect(page.getByRole("option", { name })).toBeVisible();
  await box.press("Enter");
  await box.pressSequentially(` ${text}`);
  await box.press("Enter");
};

const runLine = (row: Locator) => row.locator("[data-run-line]");

const runPane = (page: Page) =>
  page.locator("[data-pane-surface]").filter({ hasText: "from Slack" });

const runsTitled = (page: Page, text: string) =>
  page.evaluate(async (wanted) => {
    const runs: { title: string }[] = await (
      await fetch("/v1/agents/runs")
    ).json();
    return runs.filter((run) => run.title.includes(wanted)).length;
  }, text);

test.use({
  storageState: CHAT_STATE,
  video:
    SHOTS === undefined
      ? "off"
      : { mode: "on", size: { width: 1440, height: 1000 } },
});
test.describe.configure({ mode: "serial", timeout: 240_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await agentReplies(`s-${RUN}`);
  await slackControl("/join", { channel: SLACK.general, user: AGENT_ID });
  await slackControl("/agent", {
    id: CLAUDE_ID,
    name: "Claude",
    reply: `${CLAUDE_REPLY}: ${CLAUDE_SESSION}`,
  });
  await slackControl("/join", { channel: SLACK.general, user: CLAUDE_ID });
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.evaluate(
    async (id) =>
      (
        await fetch(`/v1/chat/workspaces/${id}/import`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        })
      ).status,
    workspaceId
  );
  expect(imported).toBe(204);
  const connected = await page.evaluate(
    async () =>
      (
        await fetch("/v1/agents/credentials", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key: "fake_e2e_key_1234", shared: false }),
        })
      ).status
  );
  expect(connected).toBe(201);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("an @mention the agent answers in Slack shows its run under the message and opens it in Agents", async ({
  page,
}) => {
  const box = await openGeneral(page);
  const asked = `fix the flaky login test ${RUN}`;
  await mentionAgent(page, box, asked);
  const row = message(page, asked);
  await expect(row).toBeVisible();

  const line = runLine(row);
  await expect(line).toHaveCount(1, { timeout: LINK_TIMEOUT_MS });
  await expect(line).toContainText(AGENT_NAME);
  await expect(line).toContainText(EARLY_STATE);
  await shot(page, "1-run-line");

  await line.hover();
  await expect(line.getByText("Open in Agents")).toBeVisible();
  await shot(page, "2-run-line-hover");
  await line.click();
  const pane = runPane(page);
  await expect(pane).toHaveCount(1);
  await expect(page).toHaveURL(CHAT_URL);
  await expect(row).toBeVisible();
  await expect(pane.getByText(asked).first()).toBeVisible();
  await expect(pane.getByText("from Slack").first()).toBeVisible();
  await expect(pane.getByText(SCRIPTED_ANSWER).first()).toBeVisible({
    timeout: LINK_TIMEOUT_MS,
  });
  await expect(line).toContainText("Ready for review", {
    timeout: LINK_TIMEOUT_MS,
  });
  await shot(page, "3-run-beside-chat");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.keyboard.press("Shift");
  await line.focus();
  await expect(line.getByText("Open in Agents")).toBeVisible();
  await shot(page, "4-dark-focused");
  await page.keyboard.press("Enter");
  await expect(pane).toHaveCount(1);
  await page.emulateMedia({ colorScheme: "light" });

  const runId = await line.getAttribute("data-run-line");
  await page.goto(`/agents?run=${runId}`);
  await expect(
    page.getByText("Started from this thread. Scripted replies there itself.")
  ).toBeVisible();
  await page.locator("[data-source-link]").click();
  await expect(page).toHaveURL(CHAT_URL);
  await expect(message(page, asked)).toBeVisible();
  await expect(runLine(message(page, asked))).toHaveCount(1);
  await shot(page, "5-back-to-message");
});

test("asking again in the same session does not start a second run", async ({
  page,
}) => {
  const box = await openGeneral(page);
  const again = `and the signup test too ${RUN}`;
  await mentionAgent(page, box, again);
  await expect(message(page, again)).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await slackControl<readonly { readonly user: string }[]>(
            "/app-mentions"
          )
        ).length,
      { timeout: LINK_TIMEOUT_MS }
    )
    .toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(8000);
  await page.reload();
  await expect(runLine(message(page, again))).toHaveCount(0);
  expect(await runsTitled(page, RUN)).toBe(1);
});

test("a mention inside a thread links the run under that reply", async ({
  page,
}) => {
  await agentReplies(`thread-${RUN}`);
  const box = await openGeneral(page);
  const root = `release checklist ${RUN}`;
  await box.click();
  await box.pressSequentially(root);
  await box.press("Enter");
  const row = message(page, root);
  await expect(row).toBeVisible();
  await row.hover();
  await row.getByRole("link", { name: "Reply to thread" }).click();
  const reply = `check staging before we ship ${RUN}`;
  await mentionAgent(page, composer(page, "Reply…"), reply);
  const pane = threadPane(page);
  await expect(runLine(message(pane, reply))).toHaveCount(1, {
    timeout: LINK_TIMEOUT_MS,
  });
  await expect(runLine(message(pane, root))).toHaveCount(0);
  await shot(page, "6-thread-run-line");
});

test("a session the user's key cannot see is never linked", async ({
  page,
}) => {
  await agentReplies(`hidden-${RUN}`);
  const box = await openGeneral(page);
  const asked = `look at the billing bug ${RUN}`;
  await mentionAgent(page, box, asked);
  await expect(message(page, asked)).toBeVisible();
  await page.waitForTimeout(10_000);
  await page.reload();
  await expect(message(page, asked)).toBeVisible();
  await expect(runLine(message(page, asked))).toHaveCount(0);
  expect(await runsTitled(page, "billing bug")).toBe(0);
});

test("a keyless agent's Slack thread is mirrored and follow-ups go back to Slack", async ({
  page,
}) => {
  const box = await openGeneral(page);
  const asked = `tidy the onboarding copy ${RUN}`;
  await mentionAgent(page, box, asked, "Claude");
  const row = message(page, asked);
  const line = runLine(row);
  await expect(line).toHaveCount(1, { timeout: LINK_TIMEOUT_MS });
  await expect(line).toContainText("Claude");
  await expect(line).toContainText("Ready for review", {
    timeout: LINK_TIMEOUT_MS,
  });
  await shot(page, "7-mirrored-run-line");

  const runId = await line.getAttribute("data-run-line");
  await page.goto(`/agents?run=${runId}`);
  await expect(
    page.getByText(
      "Mirrored from this thread. Messages you send here are posted there as you, mentioning Claude."
    )
  ).toBeVisible();
  await expect(page.getByText(CLAUDE_REPLY).first()).toBeVisible();

  const mentions = async () =>
    (
      await slackControl<readonly { readonly agent: string }[]>("/app-mentions")
    ).filter(({ agent }) => agent === CLAUDE_ID).length;
  const before = await mentions();
  const followUp = `also update the empty state ${RUN}`;
  const field = page.getByLabel("Message the agent");
  await field.fill(followUp);
  await field.press("ControlOrMeta+Enter");
  await expect(page.getByText(followUp).first()).toBeVisible();
  await expect
    .poll(mentions, { timeout: LINK_TIMEOUT_MS })
    .toBeGreaterThan(before);
  await expect(page.getByText(CLAUDE_REPLY)).toHaveCount(2, {
    timeout: LINK_TIMEOUT_MS,
  });
  await shot(page, "8-mirrored-follow-up");

  await page.locator("[data-source-link]").click();
  await expect(page).toHaveURL(CHAT_URL);
  await expect(runLine(message(page, asked))).toHaveCount(1);
  expect(await runsTitled(page, "onboarding copy")).toBe(1);
});
