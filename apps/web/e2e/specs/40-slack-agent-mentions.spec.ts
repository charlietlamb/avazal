import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  prepareChat,
  sidebarLink,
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

const AGENT = { id: "U0AGENT", name: "Devin", reply: "pong from Devin" };
const OPEN_ATTEMPT_MS = 10_000;
const AGENT_TIMEOUT_MS = 30_000;
const RUN = Date.now().toString(36);

interface AppMention {
  readonly agent: string;
  readonly channel: string;
  readonly threadTs: string;
  readonly ts: string;
  readonly user: string;
}

let workspaceId = "";

const appMentions = () => slackControl<readonly AppMention[]>("/app-mentions");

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

const repliesIn = (ts: string) =>
  slackControl<readonly { readonly text: string; readonly user: string }[]>(
    `/replies?channel=${SLACK.general}&ts=${ts}`
  );

const agentAnswered = (ts: string) =>
  expect
    .poll(
      async () =>
        (await repliesIn(ts))
          .filter((reply) => reply.user === AGENT.id)
          .map((reply) => reply.text),
      { timeout: AGENT_TIMEOUT_MS }
    )
    .toContain(AGENT.reply);

const mentionAgent = async (page: Page, box: Locator, text: string) => {
  await box.click();
  await box.pressSequentially("@Devi");
  await expect(page.getByRole("option", { name: AGENT.name })).toBeVisible();
  await box.press("Enter");
  await box.pressSequentially(` ${text}`);
  await box.press("Enter");
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 180_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await slackControl("/agent", AGENT);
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
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("mentioning a bot outside the channel offers to add it, and once added it answers", async ({
  page,
}) => {
  const box = await openGeneral(page);
  const missed = `can you check the deploy ${RUN}`;
  await mentionAgent(page, box, missed);
  await expect(message(page, missed)).toBeVisible();
  await expect(page.getByText("Devin isn't in #general")).toBeVisible({
    timeout: AGENT_TIMEOUT_MS,
  });
  expect(await appMentions()).toEqual([]);

  await page.getByRole("button", { name: "Add them" }).click();
  await expect(page.getByText("Added Devin to #general")).toBeVisible({
    timeout: AGENT_TIMEOUT_MS,
  });
  expect(
    await slackControl<readonly string[]>(`/members?channel=${SLACK.general}`)
  ).toContain(AGENT.id);

  await mentionAgent(page, box, `please check the deploy ${RUN}`);
  await expect.poll(appMentions, { timeout: AGENT_TIMEOUT_MS }).toEqual([
    expect.objectContaining({
      agent: AGENT.id,
      channel: SLACK.general,
      user: SLACK.alice,
    }),
  ]);
  const [mention] = await appMentions();
  expect(mention?.threadTs).toBe(mention?.ts);
  await agentAnswered(mention?.ts ?? "");
  await expect(page.getByText("Devin isn't in #general")).toHaveCount(0);
});

test("a mention inside a thread reaches the bot in that thread", async ({
  page,
}) => {
  const box = await openGeneral(page);
  const root = `release thread ${RUN}`;
  await box.click();
  await box.pressSequentially(root);
  await box.press("Enter");
  const row = message(page, root);
  await expect(row).toBeVisible();
  await row.hover();
  await row.getByRole("link", { name: "Reply in thread" }).click();

  await mentionAgent(page, composer(page, "Reply…"), `and staging ${RUN}`);
  await expect
    .poll(async () => (await appMentions()).length, {
      timeout: AGENT_TIMEOUT_MS,
    })
    .toBe(2);
  const mention = (await appMentions()).at(-1);
  expect(mention?.threadTs).not.toBe(mention?.ts);
  await agentAnswered(mention?.threadTs ?? "");
  await expect(page.getByText("Devin isn't in #general")).toHaveCount(0);
});
