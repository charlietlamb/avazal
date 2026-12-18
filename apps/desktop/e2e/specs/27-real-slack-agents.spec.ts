import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  importEveryChannel,
  refreshImport,
  SLACK_TIMEOUT_MS,
} from "../real-slack/connect-workspace";
import {
  loadSlackStateIntoElectron,
  readSlackState,
  type SlackState,
  slackCookieHeader,
  slackToken,
} from "../real-slack/slack-state";

const CHANNEL = process.env.SLACK_AGENTS_CHANNEL ?? "";
const CHANNEL_NAME = process.env.SLACK_AGENTS_CHANNEL_NAME ?? "";
const AGENT = process.env.SLACK_AGENT_NAME ?? "";
const SHOTS = process.env.E2E_SHOT_DIR;
const ADD_DIALOG = new RegExp(`^Add agents and apps to #${CHANNEL_NAME}`);
const AGENT_OPTION = new RegExp(AGENT);

interface SidebarBody {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

interface SlackUser {
  readonly id: string;
  readonly is_bot?: boolean;
  readonly real_name?: string;
}

const slack = async (
  state: SlackState,
  method: string,
  params: Record<string, string>
) => {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      cookie: slackCookieHeader(state),
      "user-agent": state.userAgent,
    },
    body: new URLSearchParams({
      token: (await slackToken(state)) ?? "",
      ...params,
    }),
  });
  return (await response.json()) as Record<string, unknown>;
};

const channelMembers = async (state: SlackState) =>
  ((
    await slack(state, "conversations.members", {
      channel: CHANNEL,
      limit: "500",
    })
  ).members ?? []) as readonly string[];

const botNamed = async (state: SlackState, name: string) => {
  const { members } = (await slack(state, "users.list", { limit: "500" })) as {
    readonly members?: readonly SlackUser[];
  };
  const bot = members?.find((user) => user.is_bot && user.real_name === name);
  if (bot === undefined) {
    throw new Error(`no ${name} bot in the test workspace`);
  }
  return bot.id;
};

test("@real-slack adds an agent to a channel and removes it, like Slack's Agents and apps tab", async ({
  browser,
}) => {
  test.setTimeout(900_000);
  if (!(CHANNEL && CHANNEL_NAME && AGENT)) {
    throw new Error(
      "Set SLACK_AGENTS_CHANNEL, SLACK_AGENTS_CHANNEL_NAME and SLACK_AGENT_NAME for the dedicated test workspace"
    );
  }
  const parity = readSlackState("SLACK_PARITY_STATE");
  const agentId = await botNamed(parity, AGENT);
  if ((await channelMembers(parity)).includes(agentId)) {
    await slack(parity, "conversations.kick", {
      channel: CHANNEL,
      user: agentId,
    });
  }
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const workspaceId = await test.step("connect the workspace", () =>
      connectSlack(desktop, browser, parity));
    await test.step("import every channel", () =>
      importEveryChannel(desktop, workspaceId));

    const conversationId =
      await test.step(`#${CHANNEL_NAME} is imported`, async () => {
        let id: string | undefined;
        await expect
          .poll(
            async () => {
              await refreshImport(desktop);
              const body = await desktop.window.evaluate(
                async (workspace) =>
                  (await (
                    await fetch(`/v1/chat/sidebar?workspaceId=${workspace}`)
                  ).json()) as SidebarBody,
                workspaceId
              );
              id = body.rows.find(
                (row) => row.conversation.externalId === CHANNEL
              )?.conversation.id;
              return id;
            },
            { timeout: SLACK_TIMEOUT_MS, intervals: [5000] }
          )
          .toBeDefined();
        return id ?? "";
      });

    const window = desktop.window;
    const tab = window.getByRole("list", { name: "Agents and apps" });
    const row = tab.getByRole("listitem").filter({ hasText: AGENT });

    await test.step("the tab offers to add agents and apps", async () => {
      await window.goto(
        `app://avazal/chat?workspace=${workspaceId}&conversation=${conversationId}&details=apps`
      );
      await expect(tab.getByText("Add agents and apps")).toBeVisible({
        timeout: SLACK_TIMEOUT_MS,
      });
      await expect(row).toHaveCount(0);
    });

    await test.step(`pick ${AGENT} and add it`, async () => {
      await tab.getByText("Add agents and apps").click();
      const dialog = window.getByRole("dialog", {
        name: ADD_DIALOG,
      });
      await dialog
        .getByRole("combobox", { name: "Find agents and apps" })
        .fill(AGENT);
      await dialog.getByRole("option", { name: AGENT_OPTION }).click();
      if (SHOTS !== undefined) {
        await window.screenshot({ path: `${SHOTS}/agents-picker.png` });
      }
      await dialog.getByRole("button", { name: "Add 1 app" }).click();
      await expect(dialog).toBeHidden({ timeout: SLACK_TIMEOUT_MS });
      await expect
        .poll(async () => (await channelMembers(parity)).includes(agentId), {
          timeout: SLACK_TIMEOUT_MS,
        })
        .toBe(true);
      await expect(row).toBeVisible({ timeout: SLACK_TIMEOUT_MS });
      await expect(row.getByText("Agent", { exact: true })).toBeVisible();
      if (SHOTS !== undefined) {
        await window.screenshot({ path: `${SHOTS}/agents-added.png` });
      }
    });

    await test.step(`remove ${AGENT} after confirming`, async () => {
      await row.getByRole("button", { name: "Remove" }).click();
      const confirm = window.getByRole("dialog", {
        name: `Remove ${AGENT} from #${CHANNEL_NAME}?`,
      });
      await confirm.getByRole("button", { name: "Remove" }).click();
      await expect
        .poll(async () => (await channelMembers(parity)).includes(agentId), {
          timeout: SLACK_TIMEOUT_MS,
        })
        .toBe(false);
      await expect(row).toHaveCount(0, { timeout: SLACK_TIMEOUT_MS });
    });
  } finally {
    if ((await channelMembers(parity)).includes(agentId)) {
      await slack(parity, "conversations.kick", {
        channel: CHANNEL,
        user: agentId,
      });
    }
    await desktop.app.close();
  }
});
