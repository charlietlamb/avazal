import { expect, type Page, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  importEveryChannel,
  SLACK_TIMEOUT_MS,
  TEAM_ID,
} from "../real-slack/connect-workspace";
import { relaySlackEvents } from "../real-slack/event-relay";
import {
  loadSlackStateIntoElectron,
  readSlackState,
  SLACK_DOMAIN,
  type SlackState,
  slackCookieHeader,
  slackToken,
} from "../real-slack/slack-state";

const CHANNEL_ID = process.env.SLACK_PARITY_CHANNEL ?? "C0CBU6N0XKK";
const SHOTS = process.env.E2E_SHOT_DIR;
const OPEN_ATTEMPT_MS = 10_000;
const REPLY_MS = 30_000;
const CHOSEN_COMMAND = /^\/giphy\s$/;
const GIPHY_URL = /giphy/;

const slackCall = async (
  state: SlackState,
  method: string,
  params: Record<string, string>
) =>
  (await (
    await fetch(`https://${SLACK_DOMAIN}.slack.com/api/${method}`, {
      method: "POST",
      headers: {
        cookie: slackCookieHeader(state),
        "user-agent": state.userAgent,
      },
      body: new URLSearchParams({
        token: (await slackToken(state)) ?? "",
        ...params,
      }),
    })
  ).json()) as Record<string, unknown>;

interface HistoryMessage {
  readonly blocks?: readonly { readonly image_url?: string }[];
  readonly ts: string;
}

const postedGifs = async (state: SlackState, since: number) => {
  const history = (await slackCall(state, "conversations.history", {
    channel: CHANNEL_ID,
    oldest: String(since / 1000),
  })) as { readonly messages?: readonly HistoryMessage[] };
  return (history.messages ?? []).filter((message) =>
    message.blocks?.some((block) => GIPHY_URL.test(block.image_url ?? ""))
  );
};

interface Draft {
  readonly destinations: readonly { readonly channel_id: string }[];
  readonly id: string;
  readonly is_deleted: boolean;
  readonly last_updated_ts: string;
}

const clearDrafts = async (state: SlackState) => {
  const { drafts = [] } = (await slackCall(state, "drafts.list", {})) as {
    readonly drafts?: readonly Draft[];
  };
  for (const draft of drafts) {
    if (
      !draft.is_deleted &&
      draft.destinations.some((place) => place.channel_id === CHANNEL_ID)
    ) {
      await slackCall(state, "drafts.delete", {
        draft_id: draft.id,
        client_last_updated_ts: String(
          Math.ceil(Number(draft.last_updated_ts) * 1000)
        ),
      });
    }
  }
};

const shot = (page: Page, name: string) =>
  SHOTS === undefined
    ? Promise.resolve()
    : page.screenshot({ path: `${SHOTS}/slash-${name}.png` });

test("@real-slack slash commands run through the bridge like they do in Slack", async ({
  browser,
}) => {
  test.setTimeout(900_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const started = Date.now();
  await clearDrafts(parity);
  const desktop = await launchDesktop();
  let relay: Awaited<ReturnType<typeof relaySlackEvents>> | undefined;
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const { window } = desktop;
    const workspaceId = await connectSlack(desktop, browser, parity);
    await importEveryChannel(desktop, workspaceId);
    relay = await relaySlackEvents({
      memberId: String((await slackCall(parity, "auth.test", {})).user_id),
      signingSecret: process.env.SLACK_SIGNING_SECRET ?? "",
      state: parity,
      teamId: TEAM_ID,
      webhookUrl: `http://127.0.0.1:${process.env.PORT}/webhooks/slack/events`,
    });
    let conversationId: string | undefined;
    await expect
      .poll(
        async () => {
          const sidebar = (await window.evaluate(
            async (id) =>
              (await fetch(`/v1/chat/sidebar?workspaceId=${id}`)).json(),
            workspaceId
          )) as {
            rows: { conversation: { id: string; externalId: string } }[];
          };
          conversationId = sidebar.rows.find(
            (row) => row.conversation.externalId === CHANNEL_ID
          )?.conversation.id;
          return conversationId;
        },
        { timeout: SLACK_TIMEOUT_MS }
      )
      .toBeDefined();
    const composer = window.getByRole("textbox", {
      name: "Message #parity",
      exact: true,
    });
    await expect
      .poll(
        async () => {
          await window.goto(
            `app://avazal/chat?workspace=${workspaceId}&conversation=${conversationId}`
          );
          return composer
            .waitFor({ timeout: OPEN_ATTEMPT_MS })
            .then(() => true)
            .catch(() => false);
        },
        { timeout: SLACK_TIMEOUT_MS }
      )
      .toBe(true);
    const ephemeral = window.locator("[data-ephemeral]");

    await test.step("typing / lists the workspace's commands", async () => {
      const option = window.getByRole("option").filter({ hasText: "/giphy" });
      await expect(async () => {
        await composer.click();
        await window.keyboard.press("ControlOrMeta+a");
        await window.keyboard.press("Backspace");
        await window.keyboard.type("/gi");
        await expect(option).toBeVisible({ timeout: OPEN_ATTEMPT_MS });
      }).toPass({ timeout: SLACK_TIMEOUT_MS });
      await shot(window, "menu");
      await window.keyboard.press("Enter");
      await expect(composer).toHaveText(CHOSEN_COMMAND);
      await window.keyboard.press("ControlOrMeta+a");
      await window.keyboard.press("Backspace");
      await expect(composer).toHaveText("");
    });

    await test.step("Slack's own /who answers privately as Slackbot", async () => {
      await composer.click();
      await window.keyboard.insertText("/who ");
      await window.keyboard.press("Enter");
      const reply = ephemeral.filter({ hasText: "Slackbot" });
      await expect(reply).toBeVisible({ timeout: REPLY_MS });
      await expect(reply).toContainText("Only visible to you");
      await expect(composer).toHaveText("");
      await shot(window, "who");
      await reply.getByRole("button", { name: "Dismiss" }).click();
      await expect(reply).toHaveCount(0);
    });

    const preview = ephemeral.filter({ hasText: "giphy" });
    const gif = preview.locator('img[src*="giphy.com"]');
    const runGiphy = async () => {
      await composer.click();
      await window.keyboard.insertText("/giphy cat");
      await window.keyboard.press("Enter");
      await expect(preview).toBeVisible({ timeout: REPLY_MS });
      await expect(gif).toHaveAttribute("src", GIPHY_URL);
    };

    await test.step("/giphy shows a private preview, and Shuffle swaps the GIF", async () => {
      await runGiphy();
      await shot(window, "giphy-preview");
      const first = await gif.getAttribute("src");
      await preview.getByRole("button", { name: "Shuffle" }).click();
      await expect(gif).not.toHaveAttribute("src", first ?? "", {
        timeout: REPLY_MS,
      });
      await expect(preview).toHaveCount(1);
      await shot(window, "giphy-shuffled");
    });

    await test.step("Cancel removes the preview", async () => {
      await preview.getByRole("button", { name: "Cancel" }).click();
      await expect(preview).toHaveCount(0, { timeout: REPLY_MS });
      expect(await postedGifs(parity, started)).toHaveLength(0);
    });

    await test.step("Send posts the GIF to the channel as you", async () => {
      await runGiphy();
      await preview.getByRole("button", { name: "Send" }).click();
      await expect(preview).toHaveCount(0, { timeout: REPLY_MS });
      await expect
        .poll(async () => (await postedGifs(parity, started)).length, {
          timeout: REPLY_MS,
        })
        .toBe(1);
      const posted = window
        .locator("article")
        .filter({ has: window.locator('img[src*="giphy.com"]') });
      await expect(posted).toHaveCount(1, { timeout: REPLY_MS });
      await expect(posted).toContainText("Parity Tester");
      await expect(posted.getByRole("button", { name: "Shuffle" })).toHaveCount(
        0
      );
      await posted.scrollIntoViewIfNeeded();
      await shot(window, "giphy-sent");
    });
  } finally {
    for (const message of await postedGifs(parity, started).catch(() => [])) {
      await slackCall(parity, "chat.delete", {
        channel: CHANNEL_ID,
        ts: message.ts,
      }).catch(() => undefined);
    }
    relay?.close();
    await desktop.app.close();
    await clearDrafts(parity).catch(() => undefined);
  }
});
