import { writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { installLatencyProbe, timeTo } from "../todo-sheet/latency";

const CANVASES = Number(process.env.PROBE_CANVASES ?? 40);
const FILE_MS = Number(process.env.PROBE_FILE_MS ?? 250);
const out: string[] = [];
let workspaceId = "";
let generalId = "";
let listId = "";

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 900 } });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 8);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: 8 });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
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
  listId = (
    await slackControl<{ readonly id: string }>("/list", {
      title: "Todo",
      user: SLACK.bob,
      schema: [
        { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
        { id: "Col1", name: "Done", type: "todo_completed" },
      ],
      items: [{ fields: { Col0: { text: "First" } } }],
    })
  ).id;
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
  for (let index = 0; index < 10; index += 1) {
    await page.request.post("/v1/documents", {
      data: {
        kind: "file",
        name: `Local doc ${index}`,
        parentId: null,
        markdown: "x",
      },
    });
  }
  await context.close();
  await slackControl("/latency", { apiMs: 250, fileMs: FILE_MS });
});

test.afterAll(async ({ browser }) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await disconnectSlack(browser);
  writeFileSync(process.env.PROBE_OUT ?? "/tmp/doc-probe.txt", out.join("\n"));
});

const log = (line: string) => {
  out.push(line);
  console.log(line);
};

const openPicker = async (page: Page, label: string, pause = 0) => {
  await page.getByRole("button", { name: "New item" }).first().click();
  const attach = page.locator('[data-design="todo-new-attach"]');
  await expect(attach).toBeVisible();
  await page.waitForTimeout(pause);
  const timing = await timeTo(
    page,
    { kind: "shown", selector: '[role="menu"] [role="menuitem"]' },
    () => attach.click()
  );
  log(`${label}\t${Math.round(timing.ms)}`);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
};

test("documents picker", async ({ page }) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 4);
  await installLatencyProbe(page);
  for (let run = 0; run < 3; run += 1) {
    await page.waitForTimeout(1500);
    const start = Date.now();
    const response = await page.request.get("/v1/documents");
    const { nodes } = (await response.json()) as { nodes: unknown[] };
    log(`GET /v1/documents\t${Date.now() - start}\tnodes ${nodes.length}`);
  }
  for (let run = 0; run < 3; run += 1) {
    await page.waitForTimeout(1500);
    await page.goto(
      `/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${listId}`
    );
    await expect(
      page.getByRole("button", { name: "New item" }).first()
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await openPicker(page, "picker cold");
    await page.waitForTimeout(500);
    await openPicker(page, "picker reopen");
    await page.reload();
    await expect(
      page.getByRole("button", { name: "New item" }).first()
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await openPicker(page, "picker after 1s in dialog", 1000);
  }
});
