import { type Browser, expect } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

export const seedMessagePicker = async (browser: Browser) => {
  await disconnectSlack(browser);
  await prepareChat(browser);
  const privateMessage = await slackControl<{ channel: string; ts: string }>(
    "/post",
    {
      channel: "C0SECRET",
      user: SLACK.alice,
      text: "Picker launch private material must stay hidden",
    }
  );
  await slackControl("/leave", { channel: "C0SECRET", user: SLACK.alice });
  const list = await slackControl<{ id: string; itemIds: string[] }>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
      { id: "Col4", name: "Message", type: "message" },
    ],
    items: [{ fields: { Col0: { text: "Link a message" } } }],
  });
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: list.id,
    label: "Todo",
  });
  const remote = await slackControl<{ channel: string; ts: string }>("/post", {
    channel: SLACK.random,
    user: SLACK.bob,
    text: "Picker launch notes from the unimported channel",
  });
  const reply = await slackControl<{ channel: string; ts: string }>("/post", {
    channel: remote.channel,
    user: SLACK.alice,
    threadTs: remote.ts,
    text: "Picker bare permalink reply survives save and reload",
  });
  await slackControl("/post", {
    channel: SLACK.general,
    user: SLACK.alice,
    text: "Picker launch notes from general",
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    {
      data: { mode: "all" },
    }
  );
  expect(imported.ok()).toBe(true);
  let generalId = "";
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const {
      rows,
    }: { rows: { conversation: { externalId: string; id: string } }[] } =
      await response.json();
    generalId =
      rows.find(({ conversation }) => conversation.externalId === SLACK.general)
        ?.conversation.id ?? "";
    expect(generalId).not.toBe("");
    expect(
      rows.some(({ conversation }) => conversation.externalId === SLACK.random)
    ).toBe(false);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
  return {
    workspaceId,
    generalId,
    listId: list.id,
    itemId: list.itemIds[0],
    privateMessage,
    replyText: "Picker bare permalink reply survives save and reload",
    replyUrl: `https://fake-workspace.slack.com/archives/${reply.channel}/p${reply.ts.replace(".", "")}`,
    remoteUrl: `https://fake-workspace.slack.com/archives/${remote.channel}/p${remote.ts.replace(".", "")}`,
  };
};
