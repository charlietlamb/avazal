import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { AGENT_CHOICES_PATH } from "@avazal/schema/agents/connections/connections-api";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { QueryClient } from "@tanstack/react-query";
import { AGENT_CHOICES } from "@/components/dev/chat/backends/fixture-agents";
import { persistable } from "@/data/device-cache/persist";
import { listAgentChoicesQuery } from "@/tasks/agents/agent-directory";
import { fetchAgentChoices } from "@/tasks/api/agent-api";

afterEach(() => mock.restore());

test("a bare shared-route 404 identifies an older API, not an empty directory", async () => {
  const fetch = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json([]));
  expect(await fetchAgentChoices()).toBeNull();
  expect(await fetchAgentChoices()).toEqual([]);
  expect(fetch.mock.calls.map(([path]) => path)).toEqual([
    AGENT_CHOICES_PATH,
    AGENT_CHOICES_PATH,
  ]);
});

test("auth failures and structured errors do not signal a missing shared route", async () => {
  spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(
      Response.json({ _tag: "NotFound" }, { status: 404 })
    );
  for (const status of [401, 403, 404]) {
    await expect(fetchAgentChoices()).rejects.toMatchObject({ status });
  }
});

test("legacy choices are cached for the authorized list only and not persisted", async () => {
  const fetch = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(AGENT_CHOICES))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const client = new QueryClient();
  const scope = {
    workspaceId: null,
    conversationId: ConversationId.make("chcv_team"),
  };
  const first = listAgentChoicesQuery({
    ...scope,
    fileId: ExternalId.make("list:one"),
  });
  const second = listAgentChoicesQuery({
    ...scope,
    fileId: ExternalId.make("list:two"),
  });
  expect(await client.fetchQuery(first)).toEqual(AGENT_CHOICES);
  await expect(client.fetchQuery(second)).rejects.toMatchObject({
    status: 404,
  });
  expect(await client.fetchQuery(first)).toEqual(AGENT_CHOICES);
  expect(fetch.mock.calls.map(([path]) => path)).toEqual([
    "/v1/chat/conversations/chcv_team/lists/list%3Aone/agents/choices",
    "/v1/chat/conversations/chcv_team/lists/list%3Atwo/agents/choices",
  ]);
  expect(persistable(client)).toEqual([]);
  client.clear();
});
