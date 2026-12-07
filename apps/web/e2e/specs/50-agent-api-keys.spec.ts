import type { PublicAccount } from "@avazal/schema/public/accounts";
import type { PublicConversation } from "@avazal/schema/public/conversations";
import type { PublicDocument } from "@avazal/schema/public/documents";
import type { PublicFile } from "@avazal/schema/public/files";
import type { PublicMessage } from "@avazal/schema/public/messages";
import { expect, type Page, test } from "@playwright/test";
import {
  callOperation,
  mcp,
  mcpOperations,
  mintKey,
  operationResult,
} from "../agents";

const KEY_PREFIX = /^avz_/;
const FORWARD_SUBJECT = /^Fwd:/;
const SLACK_ACCOUNT = /^chws_/;
const UPLOAD_ID = /^att_/;
const MAILBOX = /^macc_/;

const call = (page: Page, secret: string, path: string, data: object) =>
  page.request.post(path, {
    headers: { authorization: `Bearer ${secret}` },
    data,
  });

const createKey = async (page: Page, name: string) => {
  await page.goto("/w/settings/api-keys");
  await page.getByRole("button", { name: "Create key" }).first().click();
  await page.locator("#name").fill(name);
  await page.getByRole("button", { name: "Create key" }).last().click();
  const secret = page.locator("[data-design=agent-key-secret]");
  await expect(secret).toHaveText(KEY_PREFIX);
  return (await secret.textContent()) ?? "";
};

const resourceOf = async (page: Page, secret: string, uri: string) => {
  const resource = await mcp<{ contents: { text: string }[] }>(
    page,
    secret,
    "resources/read",
    { uri }
  );
  return JSON.parse(resource.contents[0]?.text ?? "null");
};

test("A key created in Settings works for the RPC API and MCP until it is revoked", async ({
  page,
}) => {
  const name = `Agent ${Date.now()}`;
  const secret = await createKey(page, name);

  const me = await call(page, secret, "/workspace/v1/me.get", {});
  expect(me.status()).toBe(200);
  expect(await me.json()).toMatchObject({ key: { name } });

  const search = await call(page, secret, "/workspace/v1/search.query", {
    q: "hello",
  });
  expect(search.status()).toBe(200);

  const write = await call(page, secret, "/workspace/v1/messages.create", {});
  expect(write.status()).toBe(403);
  expect(await write.json()).toMatchObject({ _tag: "ScopeRequired" });

  const listed = await mcp<{ tools: { name: string }[] }>(
    page,
    secret,
    "tools/list"
  );
  expect(listed.tools.map(({ name }) => name)).toEqual(
    expect.arrayContaining(["search", "read", "whoami"])
  );
  const tools = await mcpOperations(page, secret);
  expect(tools).toContain("conversations_list");
  expect(tools).not.toContain("messages_create");
  expect(tools).not.toContain("messages_send");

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

  const revoked = await call(page, secret, "/workspace/v1/me.get", {});
  expect(revoked.status()).toBe(401);
});

test("A key only gets the tools its concept scopes allow", async ({ page }) => {
  await page.goto("/w");
  const reader = await mintKey(page, ["messages:read", "tasks:read"]);
  const readerTools = await mcpOperations(page, reader);
  expect(readerTools).toEqual(
    expect.arrayContaining([
      "conversations_list",
      "messages_list",
      "tasks_list",
      "comments_list",
      "accounts_list",
    ])
  );
  for (const hidden of [
    "messages_create",
    "reactions_create",
    "tasks_update",
    "comments_create",
    "documents_list",
  ]) {
    expect(readerTools).not.toContain(hidden);
  }

  const writer = await mintKey(page, [
    "messages:read",
    "messages:write",
    "tasks:read",
    "tasks:write",
  ]);
  const writerTools = await mcpOperations(page, writer);
  expect(writerTools).toEqual(
    expect.arrayContaining([
      "messages_update",
      "reactions_create",
      "reactions_delete",
      "tasks_update",
      "comments_create",
    ])
  );
  expect(writerTools).not.toContain("messages_send");
  expect(writerTools).not.toContain("documents_update");

  const rejected = await call(page, reader, "/workspace/v1/tasks.update", {
    id: "ENG-1",
    done: true,
  });
  expect(rejected.status()).toBe(403);
  expect(await rejected.json()).toMatchObject({ _tag: "ScopeRequired" });

  const oldScope = await page.request.post("/v1/agents/keys", {
    data: { name: `Old ${Date.now()}`, scopes: ["chat:read"] },
  });
  expect(oldScope.status()).toBeGreaterThanOrEqual(400);
});

const firstMessage = async (
  page: Page,
  secret: string,
  conversations: readonly PublicConversation[]
) => {
  for (const { id } of conversations) {
    const messages = await callOperation<{ items: PublicMessage[] }>(
      page,
      secret,
      "messages_list",
      { conversation: id }
    );
    const message = messages.items[0];
    if (message !== undefined) {
      return { conversation: id, messageId: message.id };
    }
  }
  throw new Error("No seeded conversation has a message");
};

test("An agent reads Slack messages, links, tasks and documents over MCP", async ({
  page,
}) => {
  const secret = await createKey(page, `Reader ${Date.now()}`);
  const tool = <A>(name: string, args: object) =>
    callOperation<A>(page, secret, name, args);

  expect(await mcpOperations(page, secret)).toEqual(
    expect.arrayContaining([
      "search_resolve",
      "messages_get",
      "lists_list",
      "lists_get",
      "tasks_list",
      "tasks_get",
      "comments_list",
      "documents_list",
      "documents_get",
    ])
  );

  const { resourceTemplates } = await mcp<{
    resourceTemplates: { uriTemplate: string }[];
  }>(page, secret, "resources/templates/list");
  expect(resourceTemplates.map((template) => template.uriTemplate)).toEqual(
    expect.arrayContaining([
      "avazal://messages/{id}",
      "avazal://tasks/{id}",
      "avazal://documents/{id}",
    ])
  );

  const accounts = await tool<{ items: PublicAccount[] }>("accounts_list", {
    source: "slack",
  });
  const account = accounts.items[0]?.id;
  expect(account).toMatch(SLACK_ACCOUNT);
  const conversations = await tool<{ items: PublicConversation[] }>(
    "conversations_list",
    { account }
  );
  for (const conversation of conversations.items) {
    expect(conversation.url).toEqual(expect.any(String));
  }
  const { conversation, messageId } = await firstMessage(
    page,
    secret,
    conversations.items
  );

  const read = await tool<{ message: PublicMessage }>("messages_get", {
    id: messageId,
  });
  expect(read.message).toMatchObject({
    id: messageId,
    conversation,
    url: expect.any(String),
    markdown: expect.any(String),
  });

  const opened = await tool<{
    conversation: PublicConversation;
    messages: PublicMessage[];
  }>("conversations_get", { id: conversation });
  expect(opened.conversation).toMatchObject({
    id: conversation,
    url: expect.any(String),
  });
  expect(opened.messages.length).toBeGreaterThan(0);
  for (const message of opened.messages) {
    expect(message.url).toEqual(expect.any(String));
  }

  expect(
    await resourceOf(
      page,
      secret,
      `avazal://messages/${encodeURIComponent(messageId)}`
    )
  ).toMatchObject({ message: { id: messageId } });

  const link = read.message.url ?? "";
  const unknown = "https://example.com/nothing";
  const resolved = await tool<{ links: unknown[] }>("search_resolve", {
    urls: [link, unknown],
  });
  expect(resolved.links).toEqual([
    { url: link, object: expect.objectContaining({ id: conversation }) },
    { url: unknown, object: null },
  ]);

  const listed = await Promise.all([
    tool<{ items: unknown[] }>("tasks_list", { assignee: "me" }),
    tool<{ items: unknown[] }>("lists_list", { source: "slack", account }),
    tool<{ items: unknown[] }>("documents_list", {}),
  ]);
  for (const listing of listed) {
    expect(listing.items).toEqual(expect.any(Array));
  }
});

test("An agent organises, edits and restores documents over MCP and reads every change back", async ({
  page,
}) => {
  await page.goto("/w");
  const secret = await mintKey(page, [
    "documents:read",
    "documents:write",
    "tasks:read",
  ]);
  const tool = <A>(name: string, args: object) =>
    callOperation<A>(page, secret, name, args);
  const stamp = Date.now();

  expect(await mcpOperations(page, secret)).toEqual(
    expect.arrayContaining([
      "documents_list",
      "documents_get",
      "documents_create",
      "documents_update",
      "documents_delete",
      "documents_revisions",
      "documents_publish",
      "tasks_list",
    ])
  );

  const folder = await tool<PublicDocument>("documents_create", {
    parentId: null,
    name: `Agent folder ${stamp}`,
    kind: "folder",
  });
  const created = await tool<PublicDocument>("documents_create", {
    parentId: folder.id,
    name: `Draft ${stamp}`,
    kind: "file",
    markdown: "# First version",
  });
  expect(created).toMatchObject({
    source: "avazal",
    url: expect.any(String),
  });
  const renamed = await tool<PublicDocument>("documents_update", {
    id: created.id,
    parentId: folder.id,
    name: `Plan ${stamp}`,
    expectedVersion: created.version,
  });
  expect(renamed).toMatchObject({
    title: `Plan ${stamp}`,
    parentId: folder.id,
  });

  const inFolder = await tool<{ items: PublicDocument[] }>("documents_list", {
    parentId: folder.id,
  });
  expect(inFolder.items.map((node) => node.title)).toEqual([`Plan ${stamp}`]);
  const found = await tool<{ items: PublicDocument[] }>("documents_list", {
    query: `plan ${stamp}`,
  });
  expect(found.items.map((node) => node.id)).toEqual([created.id]);

  const updated = await tool<PublicDocument>("documents_update", {
    id: created.id,
    expectedRevisionId: renamed.revisionId,
    markdown: "# Second version",
  });
  expect(updated.markdown).toContain("Second version");

  const context = await tool<PublicDocument>("documents_get", {
    id: created.id,
    context: true,
  });
  expect(context.markdown).toContain("Second version");
  expect(context.url).toEqual(expect.any(String));
  expect(context.publish).toBeNull();
  expect(context.context?.folders.map((node) => node.id)).toEqual([folder.id]);
  expect(context.context?.workItems).toEqual([]);

  expect(
    await resourceOf(
      page,
      secret,
      `avazal://documents/${encodeURIComponent(created.id)}`
    )
  ).toMatchObject({ id: created.id, markdown: "# Second version" });

  const history = await tool<{ items: { id: string }[] }>(
    "documents_revisions",
    { id: created.id }
  );
  const first = history.items.at(-1);
  expect(history.items.length).toBeGreaterThanOrEqual(2);
  const old = await tool<PublicDocument>("documents_get", {
    id: created.id,
    revisionId: first?.id,
  });
  expect(old.markdown).toContain("First version");

  const restored = await tool<PublicDocument>("documents_update", {
    id: created.id,
    restore: first?.id,
    expectedRevisionId: updated.revisionId,
    expectedGeneration: 0,
  });
  expect(restored.markdown).toContain("First version");
  const reread = await tool<PublicDocument>("documents_get", {
    id: created.id,
  });
  expect(reread.markdown).toContain("First version");

  await tool("documents_delete", {
    id: created.id,
    expectedVersion: reread.version,
  });
  const emptied = await tool<{ items: PublicDocument[] }>("documents_list", {
    parentId: folder.id,
  });
  expect(emptied.items).toEqual([]);

  const linear = await tool<{ items: PublicAccount[] }>("accounts_list", {
    source: "linear",
  });
  expect(linear.items).toEqual(expect.any(Array));
});

const DAY_MS = 86_400_000;

const draftIds = async (page: Page, secret: string) =>
  (
    await callOperation<{ items: PublicMessage[] }>(
      page,
      secret,
      "messages_list",
      {
        source: "gmail",
        state: "draft",
        limit: 100,
      }
    )
  ).items.map(({ id }) => id);

test("An agent uploads, drafts and forwards email over MCP", async ({
  page,
}) => {
  const secret = await mintKey(page, [
    "messages:read",
    "messages:write",
    "settings:read",
  ]);
  const tool = <A>(name: string, args: object) =>
    callOperation<A>(page, secret, name, args);

  const tools = await mcpOperations(page, secret);
  expect(tools).toEqual(
    expect.arrayContaining([
      "messages_create",
      "messages_update",
      "messages_delete",
      "messages_list",
      "files_create",
      "files_get",
      "files_delete",
      "accounts_list",
      "settings_get",
    ])
  );
  expect(tools).not.toContain("messages_send");

  const upload = await tool<PublicFile>("files_create", {
    filename: "agenda.txt",
    contentType: "text/plain",
    data: Buffer.from("1. Launch plan").toString("base64"),
  });
  expect(upload).toMatchObject({ name: "agenda.txt", size: 14 });
  expect(upload.id).toMatch(UPLOAD_ID);

  const mailboxes = await tool<{ items: PublicAccount[] }>("accounts_list", {
    source: "gmail",
  });
  const account = mailboxes.items[0]?.id;
  expect(account).toMatch(MAILBOX);

  const subject = `Agenda ${Date.now()}`;
  const created = await tool<PublicMessage>("messages_create", {
    account,
    to: ["ada@example.com"],
    subject,
    text: "Agenda to follow.",
    draft: true,
  });
  expect(created).toMatchObject({ state: "draft", source: "gmail" });
  const read = await tool<{ message: PublicMessage }>("messages_get", {
    id: created.id,
  });
  expect(read.message).toMatchObject({
    id: created.id,
    provider: { source: "gmail", subject, to: ["ada@example.com"] },
  });

  const threads = await tool<{ items: PublicConversation[] }>(
    "conversations_list",
    { source: "gmail", limit: 1 }
  );
  const thread = await tool<{
    conversation: PublicConversation;
    messages: PublicMessage[];
  }>("conversations_get", { id: threads.items[0]?.id });
  expect(thread.conversation.url).toEqual(expect.any(String));
  for (const message of thread.messages) {
    expect(message.url).toEqual(expect.any(String));
  }
  const forward = await tool<PublicMessage>("messages_create", {
    forward: thread.messages.at(-1)?.id,
    draft: true,
  });
  expect(forward.provider).toMatchObject({
    source: "gmail",
    subject: expect.stringMatching(FORWARD_SUBJECT),
  });
  expect(await draftIds(page, secret)).toEqual(
    expect.arrayContaining([created.id, forward.id])
  );

  for (const id of [created.id, forward.id]) {
    await tool("messages_delete", { id });
  }
  await tool("files_delete", { id: upload.id });
  const left = await draftIds(page, secret);
  expect(left).not.toContain(created.id);
  expect(left).not.toContain(forward.id);
  const gone = await operationResult(page, secret, "messages_get", {
    id: created.id,
  });
  expect(gone.isError).toBe(true);

  expect(await tool("settings_get", {})).toMatchObject({
    drafting: expect.objectContaining({ draftsEnabled: expect.any(Boolean) }),
  });
});

test("An agent reads calendars, scheduling preferences and free times over MCP, changes calendars directly, and an assistant change waits for a person's approval", async ({
  page,
}) => {
  const secret = await mintKey(page, [
    "events:read",
    "settings:read",
    "settings:write",
  ]);
  const tool = <A>(name: string, args: object) =>
    callOperation<A>(page, secret, name, args);

  const { availability, calendars } = await tool<{
    availability: { meetingMinutes: number };
    calendars: { shown: string[] };
  }>("settings_get", { timeZone: "Europe/London" });
  expect(availability.meetingMinutes).toEqual(expect.any(Number));

  const accounts = await tool<{
    items: { id: string; provider: { shown: boolean } }[];
  }>("accounts_list", { source: "google-calendar" });
  expect(
    accounts.items
      .filter(({ provider }) => provider.shown)
      .map(({ id }) => id)
      .toSorted()
  ).toEqual(calendars.shown.toSorted());

  const saved = await tool<{ calendars: { shown: string[] } }>(
    "settings_update",
    { calendars }
  );
  expect(saved.calendars.shown.toSorted()).toEqual(calendars.shown.toSorted());

  const refused = await operationResult(page, secret, "settings_update", {
    assistant: { notices: { urgent: { slackDm: false } } },
  });
  expect(refused.isError).toBe(true);
  expect(JSON.parse(refused.content[0]?.text ?? "null")).toMatchObject({
    _tag: "ToolNotGranted",
  });

  const start = Date.now() + DAY_MS;
  const free = await tool<{ slots: unknown[] }>("events_find_time", {
    window: {
      start: new Date(start).toISOString(),
      end: new Date(start + 7 * DAY_MS).toISOString(),
    },
    durationMinutes: 30,
  });
  expect(free.slots.length).toBeGreaterThan(0);
});
