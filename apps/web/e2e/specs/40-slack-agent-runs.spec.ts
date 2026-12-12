import { expect, type Locator, type Page, test } from "@playwright/test";
import { openRun, prepareAgentChat, runCard } from "../agent-chat";
import { CHAT_STATE, composer, message, threadPane } from "../chat";
import {
  disconnectSlack,
  openGeneral as openSlackGeneral,
  SLACK,
  SLACK_CONTROL,
  slackControl,
  slackRequests,
} from "../slack";

const RUN = Date.now().toString(36);
const AGENT_ID = "U0SCRIPTED";
const AGENT_NAME = "Scripted";
const SESSION_URL = "https://agents.avazal.test/runs";
const LINK_TIMEOUT_MS = 60_000;
const SHOTS = process.env.E2E_SHOTS_DIR;
const SLACK_TS = /^[0-9]+\.[0-9]+$/;
const EARLY_STATE = /Running|Queued|Idle/;
const CHAT_URL = /\/w\/chat\?.*conversation=/;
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

const openGeneral = (page: Page) => openSlackGeneral(page, workspaceId);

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
  workspaceId = await prepareAgentChat(browser);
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

  const card = runCard(row);
  await expect(card).toHaveCount(1, { timeout: LINK_TIMEOUT_MS });
  await expect(card).toContainText(AGENT_NAME);
  await expect(card).toContainText(EARLY_STATE);
  await shot(page, "1-run-card");

  await openRun(card).click();
  const pane = runPane(page);
  await expect(pane).toHaveCount(1);
  await expect(page).toHaveURL(CHAT_URL);
  await expect(row).toBeVisible();
  await expect(pane.getByText(asked).first()).toBeVisible();
  await expect(pane.getByText("from Slack").first()).toBeVisible();
  await expect(pane.getByText(SCRIPTED_ANSWER).first()).toBeVisible({
    timeout: LINK_TIMEOUT_MS,
  });
  await expect(card).toContainText("Idle", {
    timeout: LINK_TIMEOUT_MS,
  });
  await shot(page, "3-run-beside-chat");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.keyboard.press("Shift");
  await openRun(card).focus();
  await shot(page, "4-dark-focused");
  await page.keyboard.press("Enter");
  await expect(pane).toHaveCount(1);
  await page.emulateMedia({ colorScheme: "light" });

  const runId = await card.getAttribute("data-run-card");
  await page.goto(`/w/agents?run=${runId}`);
  await expect(
    page.getByText("Started from this thread. Scripted replies there itself.")
  ).toBeVisible();
  await page.locator("[data-source-link]").click();
  await expect(page).toHaveURL(CHAT_URL);
  await expect(message(page, asked)).toBeVisible();
  await expect(runCard(message(page, asked))).toHaveCount(1);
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
  await expect(runCard(message(page, again))).toHaveCount(0);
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
  await expect(row).toHaveAttribute("data-message", SLACK_TS);
  await row.hover();
  await row.getByRole("link", { name: "Reply to thread" }).click();
  const reply = `check staging before we ship ${RUN}`;
  await mentionAgent(page, composer(page, "Reply…"), reply);
  const pane = threadPane(page);
  await expect(runCard(message(pane, reply))).toHaveCount(1, {
    timeout: LINK_TIMEOUT_MS,
  });
  await expect(runCard(message(pane, root))).toHaveCount(0);
  await shot(page, "6-thread-run-card");

  const followUp = composer(page, "Reply…");
  await expect(pane.getByText("Steer the run…")).toBeVisible();
  const forwards: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().includes("/agents/runs/")
    ) {
      forwards.push(request.url());
    }
  });
  const text = `merge ${RUN}`;
  await followUp.click();
  await followUp.pressSequentially(text);
  await followUp.press("Enter");
  const posts = async () =>
    (await slackRequests()).filter(
      (call) => call.method === "chat.postMessage" && call.params.text === text
    );
  await expect.poll(posts).toMatchObject([{ tokenUserId: SLACK.alice }]);
  expect(forwards).toEqual([]);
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
  await expect(runCard(message(page, asked))).toHaveCount(0);
  expect(await runsTitled(page, "billing bug")).toBe(0);
});

test("a keyless agent's Slack thread is mirrored and follow-ups go back to Slack", async ({
  page,
}) => {
  const box = await openGeneral(page);
  const asked = `tidy the onboarding copy ${RUN}`;
  await mentionAgent(page, box, asked, "Claude");
  const row = message(page, asked);
  const card = runCard(row);
  await expect(card).toHaveCount(1, { timeout: LINK_TIMEOUT_MS });
  await expect(card).toContainText("Claude");
  await expect(card).toContainText("Idle", {
    timeout: LINK_TIMEOUT_MS,
  });
  await shot(page, "7-mirrored-run-card");

  const runId = await card.getAttribute("data-run-card");
  await page.goto(`/w/agents?run=${runId}`);
  await expect(
    page.getByText(
      "Mirrored from this thread. Messages you send here are posted there as you, mentioning Claude Code."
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
  await field.press("Enter");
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
  await expect(runCard(message(page, asked))).toHaveCount(1);
  expect(await runsTitled(page, "onboarding copy")).toBe(1);
});
