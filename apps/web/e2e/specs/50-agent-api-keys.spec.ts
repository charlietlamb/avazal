import { expect, type Page, test } from "@playwright/test";

const KEY_PREFIX = /^avz_/;
const MCP_HEADERS = {
  accept: "application/json, text/event-stream",
  "content-type": "application/json",
};

const call = (page: Page, secret: string, path: string, data: object) =>
  page.request.post(path, {
    headers: { authorization: `Bearer ${secret}` },
    data,
  });

const mcpTools = async (page: Page, secret: string) => {
  const response = await page.request.post("/mcp", {
    headers: { ...MCP_HEADERS, authorization: `Bearer ${secret}` },
    data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");
  const body = (await response.json()) as {
    result: { tools: { name: string }[] };
  };
  return body.result.tools.map((tool) => tool.name);
};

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
