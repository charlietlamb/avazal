import type { LedgerTrigger } from "@avazal/ledger/schema/trigger";
import type { Runs } from "@avazal/ledger/schema/trigger-runs";
import { expect, type Page, test } from "@playwright/test";
import { ledger } from "../ledger/inbox-scenarios-seed";
import { SLACK, slackControl } from "../slack";

const CHANNELS = [
  { id: "C0TRIGGERFIRST", name: "trigger-first" },
  { id: "C0TRIGGERSECOND", name: "trigger-second" },
  { id: "C0TRIGGEROTHER", name: "trigger-other" },
] as const;

const SELECTED = CHANNELS.slice(0, 2);
const ANY_CHANNEL = "Any channel";
const ANY_PROMPT = "Message me about activity in any recorded channel.";
const SELECTED_PROMPT = "Message me about activity in the selected channels.";
const MATCH_TIMEOUT = 60_000;
const SLACK_MENU = /^Slack/;
const CHANNELS_MENU = /^Channels/;

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs the live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.setTimeout(180_000);

const recordChannels = async (page: Page) => {
  await slackControl("/consent-as", { user: SLACK.alice });
  const { status, body } = await ledger<{ url: string }>(
    page,
    "sources.connect",
    { kind: "slack" }
  );
  expect(status).toBe(200);
  expect(new URL(body.url).hostname).toBe("127.0.0.1");
  await page.goto(body.url);
  const sourceId = new URL(page.url()).searchParams.get("source");
  expect(sourceId).toBeTruthy();

  for (const channel of CHANNELS) {
    await slackControl("/conversation", {
      ...channel,
      kind: "public_channel",
      members: [SLACK.alice, SLACK.bob],
    });
  }
  const targets = await ledger(page, "targets.set", {
    sourceId,
    ids: CHANNELS.map(({ id }) => id),
  });
  expect(targets.status, JSON.stringify(targets.body)).toBe(200);
};

const createTrigger = async (
  page: Page,
  prompt: string,
  picks: readonly string[]
) => {
  await page.getByRole("button", { name: "New trigger" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('[data-design="when-chip"]').click();
  await page.getByRole("menuitem", { name: SLACK_MENU }).click();
  await page.getByRole("menuitem", { name: CHANNELS_MENU }).click();

  for (const name of picks) {
    const option = page.getByRole("menuitemcheckbox", { name, exact: true });
    await option.click();
    await expect(option).toBeChecked();
  }
  await dialog.getByRole("heading", { level: 2 }).click();
  await dialog
    .getByRole("textbox", { name: "Describe a trigger" })
    .fill(prompt);

  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/triggers.create")),
    dialog.getByRole("button", { name: "Create trigger" }).click(),
  ]);
  expect(response.ok(), await response.text()).toBe(true);
  await expect(dialog).toBeHidden();
  return (await response.json()) as typeof LedgerTrigger.Encoded;
};

const runChannels = async (page: Page, triggerId: string) => {
  const { body, status } = await ledger<typeof Runs.Encoded>(
    page,
    "runs.list",
    {
      triggerId,
    }
  );
  expect(status, JSON.stringify(body)).toBe(200);
  return body.items
    .map(({ sourceUrl }) =>
      sourceUrl === undefined
        ? null
        : new URL(sourceUrl).searchParams.get("channel")
    )
    .sort();
};

test("personal Slack rules fire for any recorded channel or just the selected channels", async ({
  page,
}) => {
  await recordChannels(page);
  await page.goto("/triggers");

  const any = await createTrigger(page, ANY_PROMPT, [ANY_CHANNEL]);
  const selected = await createTrigger(
    page,
    SELECTED_PROMPT,
    SELECTED.map(({ name }) => name)
  );
  expect(any.when.sources).toMatchObject([{ _tag: "Message", conditions: [] }]);
  expect(selected.when.sources).toMatchObject([
    {
      _tag: "Message",
      conditions: [
        {
          fieldId: "where",
          op: { _tag: "Is", values: SELECTED.map(({ id }) => id) },
        },
      ],
    },
  ]);

  for (const { id, name } of CHANNELS.toReversed()) {
    await slackControl("/post", {
      channel: id,
      user: SLACK.bob,
      text: `New post in ${name}`,
    });
  }

  await expect
    .poll(() => runChannels(page, any.id), { timeout: MATCH_TIMEOUT })
    .toEqual(CHANNELS.map(({ id }) => id).sort());
  await expect
    .poll(() => runChannels(page, selected.id), { timeout: MATCH_TIMEOUT })
    .toEqual(SELECTED.map(({ id }) => id).sort());
});
