# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 44-todo-document-picker.spec.ts >> picker latency with 250ms Slack and 250ms files
- Location: apps/web/e2e/specs/44-todo-document-picker.spec.ts:42:3

# Error details

```
Error: {"_tag":"DocumentNotFound"}

expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
```

# Page snapshot

```yaml
- generic [ref=e1]:
  - heading "Command menu" [level=2] [ref=e2]
  - paragraph [ref=e3]: Run a command or jump to a place
```

# Test source

```ts
  1   | import { type Browser, expect } from "@playwright/test";
  2   | import { CHAT_STATE, prepareChat } from "../chat";
  3   | import {
  4   |   disconnectSlack,
  5   |   linkSlack,
  6   |   SLACK,
  7   |   SYNC_TIMEOUT_MS,
  8   |   slackControl,
  9   |   slackWorkspaceId,
  10  | } from "../slack";
  11  | 
  12  | const CANVASES = 40;
  13  | 
  14  | export const seedDocumentPicker = async (browser: Browser) => {
  15  |   let generalId = "";
  16  |   await disconnectSlack(browser);
  17  |   await prepareChat(browser);
  18  |   await slackControl("/channels", { count: 32 });
  19  |   const list = await slackControl<{
  20  |     readonly id: string;
  21  |     readonly itemIds: readonly string[];
  22  |   }>("/list", {
  23  |     title: "Todo",
  24  |     user: SLACK.bob,
  25  |     schema: [
  26  |       { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  27  |       { id: "Col1", name: "Done", type: "todo_completed" },
  28  |     ],
  29  |     items: [
  30  |       { fields: { Col0: { text: "First" } } },
  31  |       { fields: { Col0: { text: "Empty" } } },
  32  |     ],
  33  |   });
  34  |   await slackControl("/tab", {
  35  |     channel: SLACK.general,
  36  |     type: "list",
  37  |     fileId: list.id,
  38  |     label: "Todo",
  39  |   });
  40  |   const context = await browser.newContext({ storageState: CHAT_STATE });
  41  |   const page = await context.newPage();
  42  |   await linkSlack(page);
  43  |   const workspaceId = await slackWorkspaceId(page);
  44  |   await page.request.put(`/v1/chat/workspaces/${workspaceId}/import`, {
  45  |     data: { mode: "all" },
  46  |   });
  47  |   await expect(async () => {
  48  |     const response = await page.request.get(
  49  |       `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
  50  |     );
  51  |     const { rows } = (await response.json()) as {
  52  |       rows: { conversation: { externalId: string; id: string } }[];
  53  |     };
  54  |     generalId =
  55  |       rows.find((row) => row.conversation.externalId === SLACK.general)
  56  |         ?.conversation.id ?? "";
  57  |     expect(generalId).not.toBe("");
  58  |   }).toPass({ timeout: SYNC_TIMEOUT_MS });
  59  |   for (let index = 0; index < CANVASES; index += 1) {
  60  |     const { id } = await slackControl<{ readonly id: string }>("/canvas", {
  61  |       title: `Canvas ${index}`,
  62  |       html: `<h1>Canvas ${index}</h1><p>Body</p>`,
  63  |       markdown: "Body",
  64  |       user: SLACK.alice,
  65  |     });
  66  |     const connected = await page.request.post("/v1/documents/slack/connect", {
  67  |       data: { conversationId: generalId, fileId: id },
  68  |     });
> 69  |     expect(connected.ok(), await connected.text()).toBe(true);
      |                                                    ^ Error: {"_tag":"DocumentNotFound"}
  70  |   }
  71  |   let documentId = "";
  72  |   for (let index = 0; index < 10; index += 1) {
  73  |     const created = await page.request.post("/v1/documents", {
  74  |       data: {
  75  |         kind: "file",
  76  |         name: `Local doc ${index}`,
  77  |         parentId: null,
  78  |         markdown: "# Local document\nPicker attachment regression.",
  79  |       },
  80  |     });
  81  |     expect(created.ok()).toBe(true);
  82  |     if (index === 0) {
  83  |       documentId = ((await created.json()) as { id: string }).id;
  84  |     }
  85  |   }
  86  |   const response = await page.request.get(
  87  |     `/v1/chat/conversations/${generalId}/lists/${list.id}`
  88  |   );
  89  |   expect(response.ok()).toBe(true);
  90  |   const source: { tasks: { id: string; work: { id: string } }[] } =
  91  |     await response.json();
  92  |   const workId = source.tasks.find(({ id }) => id === list.itemIds[0])?.work.id;
  93  |   expect(workId).toBeDefined();
  94  |   const linked = await page.request.post(`/v1/work/items/${workId}/documents`, {
  95  |     data: { conversationId: generalId, documentId },
  96  |   });
  97  |   expect(linked.ok()).toBe(true);
  98  |   await context.close();
  99  |   return {
  100 |     workspaceId,
  101 |     generalId,
  102 |     listId: list.id,
  103 |     itemId: list.itemIds[0],
  104 |     emptyItemId: list.itemIds[1],
  105 |     documentId,
  106 |   };
  107 | };
  108 | 
```