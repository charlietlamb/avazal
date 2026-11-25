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

const CANVASES = 40;

export const seedDocumentPicker = async (browser: Browser) => {
  let generalId = "";
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: 32 });
  const list = await slackControl<{
    readonly id: string;
    readonly itemIds: readonly string[];
  }>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
    ],
    items: [
      { fields: { Col0: { text: "First" } } },
      { fields: { Col0: { text: "Empty" } } },
    ],
  });
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: list.id,
    label: "Todo",
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  await page.request.put(`/v1/chat/workspaces/${workspaceId}/import`, {
    data: { mode: "all" },
  });
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const { rows } = (await response.json()) as {
      rows: { conversation: { externalId: string; id: string } }[];
    };
    generalId =
      rows.find((row) => row.conversation.externalId === SLACK.general)
        ?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  for (let index = 0; index < CANVASES; index += 1) {
    const { id } = await slackControl<{ readonly id: string }>("/canvas", {
      title: `Canvas ${index}`,
      html: `<h1>Canvas ${index}</h1><p>Body</p>`,
      markdown: "Body",
      user: SLACK.alice,
    });
    const connected = await page.request.post("/v1/documents/slack/connect", {
      data: { conversationId: generalId, fileId: id },
    });
    expect(connected.ok(), await connected.text()).toBe(true);
  }
  let documentId = "";
  for (let index = 0; index < 10; index += 1) {
    const created = await page.request.post("/v1/documents", {
      data: {
        kind: "file",
        name: `Local doc ${index}`,
        parentId: null,
        markdown: "# Local document\nPicker attachment regression.",
      },
    });
    expect(created.ok()).toBe(true);
    if (index === 0) {
      documentId = ((await created.json()) as { id: string }).id;
    }
  }
  const response = await page.request.get(
    `/v1/chat/conversations/${generalId}/lists/${list.id}`
  );
  expect(response.ok()).toBe(true);
  const source: { tasks: { id: string; work: { id: string } }[] } =
    await response.json();
  const workId = source.tasks.find(({ id }) => id === list.itemIds[0])?.work.id;
  expect(workId).toBeDefined();
  const linked = await page.request.post(`/v1/work/items/${workId}/documents`, {
    data: { conversationId: generalId, documentId },
  });
  expect(linked.ok()).toBe(true);
  await context.close();
  return {
    workspaceId,
    generalId,
    listId: list.id,
    itemId: list.itemIds[0],
    emptyItemId: list.itemIds[1],
    documentId,
  };
};
