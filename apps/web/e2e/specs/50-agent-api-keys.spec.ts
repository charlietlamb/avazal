import { expect, type Page, test } from "@playwright/test";
import { callTool, mcp, mcpTools } from "../agents";

const KEY_PREFIX = /^avz_/;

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
