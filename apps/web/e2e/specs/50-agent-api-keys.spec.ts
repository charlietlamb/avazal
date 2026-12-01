import { expect, type Page, test } from "@playwright/test";
import { callTool, mcp, mcpTools, mintKey } from "../agents";

const KEY_PREFIX = /^avz_/;
const FORWARD_SUBJECT = /^Fwd:/;

const call = (page: Page, secret: string, path: string, data: object) =>
  page.request.post(path, {
    headers: { authorization: `Bearer ${secret}` },
    data,
  });

const createKey = async (page: Page, name: string) => {
  await page.goto("/settings/api-keys");
  await page.getByRole("button", { name: "Create key" }).first().click();
  await page.locator("#name").fill(name);
  await page.getByRole("button", { name: "Create key" }).last().click();
  const secret = page.locator("[data-design=agent-key-secret]");
  await expect(secret).toHaveText(KEY_PREFIX);
  return (await secret.textContent()) ?? "";
};

test("A key created in Settings works for the RPC API and MCP until it is revoked", async ({
  page,
}) => {
  const name = `Agent ${Date.now()}`;
  const secret = await createKey(page, name);

  const me = await call(page, secret, "/v1/me.get", {});
  expect(me.status()).toBe(200);
  expect(await me.json()).toMatchObject({ key: { name } });

  const search = await call(page, secret, "/v1/search.query", { q: "hello" });
  expect(search.status()).toBe(200);

  const write = await call(page, secret, "/v1/drafts.create", {});
  expect(write.status()).toBe(403);
  expect(await write.json()).toMatchObject({ _tag: "ScopeRequired" });

  const tools = await mcpTools(page, secret);
  expect(tools).toContain("threads_list");
  expect(tools).not.toContain("threads_reply");

  await page.getByRole("button", { name: "I've copied it" }).click();
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText(secret);
  await row.getByRole("button", { name: "Revoke" }).click();
  const revoking = page.waitForResponse(
    (response) => response.request().method() === "DELETE"
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Revoke" })
    .click();
  expect((await revoking).status()).toBe(204);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);

  const revoked = await call(page, secret, "/v1/me.get", {});
  expect(revoked.status()).toBe(401);
});

const firstMessage = async (
  page: Page,
  secret: string,
  conversationIds: readonly string[]
) => {
  for (const conversationId of conversationIds) {
    const messages = await callTool<{ items: { id: string }[] }>(
      page,
      secret,
      "messages_list",
      { conversationId }
    );
    const message = messages.items[0];
    if (message !== undefined) {
      return { conversationId, messageId: message.id };
    }
  }
  throw new Error("No seeded conversation has a message");
};

test("An agent reads Slack messages, links, todos and canvases over MCP", async ({
  page,
}) => {
  const secret = await createKey(page, `Reader ${Date.now()}`);

  expect(await mcpTools(page, secret)).toEqual(
    expect.arrayContaining([
      "refs_resolve",
      "messages_get",
      "lists_list",
      "lists_get",
      "lists_item",
      "todos_mine",
      "canvases_list",
      "canvases_get",
    ])
  );

  const { resourceTemplates } = await mcp<{
    resourceTemplates: { uriTemplate: string }[];
  }>(page, secret, "resources/templates/list");
  expect(resourceTemplates.map((template) => template.uriTemplate)).toEqual(
    expect.arrayContaining([
      "avazal://messages/{conversationId}/{messageId}",
      "avazal://canvases/{conversationId}/{fileId}",
    ])
  );

  const workspaces = await callTool<{
    items: { workspace: { id: string } }[];
  }>(page, secret, "workspaces_list", {});
  const workspaceId = workspaces.items[0]?.workspace.id;
  const conversations = await callTool<{
    items: { conversation: { id: string } }[];
  }>(page, secret, "conversations_list", { workspaceId });
  const { conversationId, messageId } = await firstMessage(
    page,
    secret,
    conversations.items.map((row) => row.conversation.id)
  );

  const read = await callTool<{ message: { id: string; markdown: string } }>(
    page,
    secret,
    "messages_get",
    { conversationId, messageId }
  );
  expect(read.message).toMatchObject({
    id: messageId,
    markdown: expect.any(String),
  });

  const resource = await mcp<{ contents: { text: string }[] }>(
    page,
    secret,
    "resources/read",
    { uri: `avazal://messages/${conversationId}/${messageId}` }
  );
  expect(JSON.parse(resource.contents[0]?.text ?? "null")).toMatchObject({
    message: { id: messageId },
  });

  const link = `https://www.avazal.com/o/${conversationId}?message=${messageId}`;
  const unknown = "https://example.com/nothing";
  const resolved = await callTool<{ links: unknown[] }>(
    page,
    secret,
    "refs_resolve",
    { urls: [link, unknown] }
  );
  expect(resolved.links).toEqual([
    { url: link, object: expect.objectContaining({ id: conversationId }) },
    { url: unknown, object: null },
  ]);

  for (const tool of ["todos_mine", "lists_list", "canvases_list"]) {
    const listed = await callTool<{ items: unknown[] }>(page, secret, tool, {
      workspaceId,
    });
    expect(listed.items).toEqual(expect.any(Array));
  }
});

interface Node {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly revisionId: string;
  readonly version: number;
}

interface Doc {
  readonly markdown: string;
  readonly node: Node;
}

test("An agent organises, edits and restores documents over MCP and reads every change back", async ({
  page,
}) => {
  await page.goto("/");
  const secret = await mintKey(page, [
    "documents:read",
    "documents:write",
    "linear:read",
  ]);
  const tool = <A>(name: string, args: object) =>
    callTool<A>(page, secret, name, args);
  const stamp = Date.now();

  expect(await mcpTools(page, secret)).toEqual(
    expect.arrayContaining([
      "documents_context",
      "documents_move",
      "documents_delete",
      "documents_history",
      "documents_revision",
      "documents_restore",
      "documents_publish",
      "linear_issues",
    ])
  );

  const folder = await tool<Node>("documents_create", {
    parentId: null,
    name: `Agent folder ${stamp}`,
    kind: "folder",
  });
  const created = await tool<Node>("documents_create", {
    parentId: folder.id,
    name: `Draft ${stamp}`,
    kind: "file",
    markdown: "# First version",
  });
  const renamed = await tool<Node>("documents_move", {
    id: created.id,
    parentId: folder.id,
    name: `Plan ${stamp}`,
    expectedVersion: created.version,
  });
  expect(renamed).toMatchObject({ name: `Plan ${stamp}`, parentId: folder.id });

  const inFolder = await tool<{ items: Node[] }>("documents_list", {
    parentId: folder.id,
  });
  expect(inFolder.items.map((node) => node.name)).toEqual([`Plan ${stamp}`]);
  const found = await tool<{ items: Node[] }>("documents_list", {
    query: `plan ${stamp}`,
  });
  expect(found.items.map((node) => node.id)).toEqual([created.id]);

  const updated = await tool<Doc>("documents_update", {
    id: created.id,
    expectedRevisionId: renamed.revisionId,
    markdown: "# Second version",
  });
  expect(updated.markdown).toContain("Second version");

  const context = await tool<{
    document: Doc;
    folders: Node[];
    workItems: unknown[];
  }>("documents_context", { id: created.id });
  expect(context.document.markdown).toContain("Second version");
  expect(context.folders.map((node) => node.id)).toEqual([folder.id]);
  expect(context.workItems).toEqual([]);

  const resource = await mcp<{ contents: { text: string }[] }>(
    page,
    secret,
    "resources/read",
    { uri: `avazal://document-context/${created.id}` }
  );
  expect(JSON.parse(resource.contents[0]?.text ?? "null")).toMatchObject({
    folders: [{ id: folder.id }],
  });

  const history = await tool<{ items: { id: string }[] }>("documents_history", {
    id: created.id,
  });
  const first = history.items.at(-1);
  expect(history.items.length).toBeGreaterThanOrEqual(2);
  const old = await tool<{ markdown: string }>("documents_revision", {
    id: created.id,
    revisionId: first?.id,
  });
  expect(old.markdown).toContain("First version");

  const restored = await tool<Doc>("documents_restore", {
    id: created.id,
    revisionId: first?.id,
    expectedRevisionId: updated.node.revisionId,
    expectedGeneration: 0,
  });
  expect(restored.markdown).toContain("First version");
  const reread = await tool<Doc>("documents_get", { id: created.id });
  expect(reread.markdown).toContain("First version");

  await tool("documents_delete", {
    id: created.id,
    expectedVersion: reread.node.version,
  });
  const emptied = await tool<{ items: Node[] }>("documents_list", {
    parentId: folder.id,
  });
  expect(emptied.items).toEqual([]);

  const linear = await tool<{ configured: boolean }>("linear_status", {});
  expect(linear.configured).toEqual(expect.any(Boolean));
});

interface Draft {
  readonly attachments: readonly { key: string; filename: string }[];
  readonly id: string;
  readonly subject: string;
}

const DAY_MS = 86_400_000;

const draftIds = async (page: Page, secret: string) =>
  (
    await callTool<{ items: Draft[] }>(page, secret, "drafts_list", {
      limit: 100,
    })
  ).items.map(({ id }) => id);

test("An agent attaches, drafts and forwards email over MCP", async ({
  page,
}) => {
  const secret = await mintKey(page, ["mail:read", "mail:write"]);

  const tools = await mcpTools(page, secret);
  expect(tools).toEqual(
    expect.arrayContaining([
      "threads_forward",
      "threads_save_draft",
      "drafts_delete",
      "outbox_list",
      "outbox_cancel",
      "attachments_upload",
      "attachments_get",
      "mailboxes_list",
      "drafting_update",
    ])
  );
  expect(tools).not.toContain("outbox_send_now");

  const attachment = await callTool<{ key: string; size: number }>(
    page,
    secret,
    "attachments_upload",
    {
      filename: "agenda.txt",
      contentType: "text/plain",
      data: Buffer.from("1. Launch plan").toString("base64"),
    }
  );
  expect(attachment.size).toBe(14);

  const subject = `Agenda ${Date.now()}`;
  const created = await callTool<Draft>(page, secret, "drafts_create", {
    to: ["ada@example.com"],
    cc: [],
    bcc: [],
    subject,
    body: "Agenda attached.",
    attachments: [attachment],
  });
  expect(
    await callTool<Draft>(page, secret, "drafts_get", { draftId: created.id })
  ).toMatchObject({
    subject,
    attachments: [{ key: attachment.key, filename: "agenda.txt" }],
  });

  const threads = await callTool<{ items: { id: string }[] }>(
    page,
    secret,
    "threads_list",
    { limit: 1 }
  );
  const thread = await callTool<{ messages: { id: string }[] }>(
    page,
    secret,
    "threads_get",
    { threadId: threads.items[0]?.id }
  );
  const forward = await callTool<Draft>(page, secret, "threads_forward", {
    messageId: thread.messages.at(-1)?.id,
    timeZone: "Europe/London",
  });
  expect(forward.subject).toMatch(FORWARD_SUBJECT);
  expect(await draftIds(page, secret)).toEqual(
    expect.arrayContaining([created.id, forward.id])
  );

  for (const draftId of [created.id, forward.id]) {
    await callTool(page, secret, "drafts_delete", { draftId });
  }
  const left = await draftIds(page, secret);
  expect(left).not.toContain(created.id);
  expect(left).not.toContain(forward.id);
  const gone = await mcp<{ isError: boolean }>(page, secret, "tools/call", {
    name: "drafts_get",
    arguments: { draftId: created.id },
  });
  expect(gone.isError).toBe(true);

  const drafting = await callTool<{ draftsEnabled: boolean }>(
    page,
    secret,
    "drafting_get",
    {}
  );
  const instructions = `Sign off as Charlie ${Date.now()}`;
  await callTool(page, secret, "drafting_update", {
    draftsEnabled: drafting.draftsEnabled,
    instructions,
  });
  expect(await callTool(page, secret, "drafting_get", {})).toEqual({
    draftsEnabled: drafting.draftsEnabled,
    instructions,
  });
});

test("An agent changes calendar choices and scheduling preferences over MCP", async ({
  page,
}) => {
  const secret = await mintKey(page, ["calendar:read", "calendar:write"]);

  const preferences = await callTool<{ meetingMinutes: number }>(
    page,
    secret,
    "availability_get",
    { timeZone: "Europe/London" }
  );
  const meetingMinutes = preferences.meetingMinutes === 45 ? 50 : 45;
  await callTool(page, secret, "availability_update", {
    ...preferences,
    meetingMinutes,
  });
  expect(await callTool(page, secret, "availability_get", {})).toMatchObject({
    meetingMinutes,
  });

  const calendars = await callTool<{
    items: { id: string; selected: boolean }[];
  }>(page, secret, "calendars_list", {});
  const shown = calendars.items
    .filter(({ selected }) => selected)
    .map(({ id }) => id);
  const selected = await callTool<{ id: string; selected: boolean }[]>(
    page,
    secret,
    "calendars_select",
    { calendarIds: shown }
  );
  expect(
    selected
      .filter((calendar) => calendar.selected)
      .map(({ id }) => id)
      .toSorted()
  ).toEqual(shown.toSorted());

  const start = Date.now() + DAY_MS;
  const free = await callTool<{ slots: unknown[] }>(
    page,
    secret,
    "availability_find",
    {
      window: {
        start: new Date(start).toISOString(),
        end: new Date(start + 7 * DAY_MS).toISOString(),
      },
      durationMinutes: 30,
    }
  );
  expect(free.slots.length).toBeGreaterThan(0);
});
