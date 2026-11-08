import { describe, expect, test } from "bun:test";
import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { QueryClient } from "@tanstack/react-query";
import { chatErrorRule } from "@/chat/chat-error-rule";
import { chatKeys } from "@/chat/data/chat-keys";
import { workspacesQuery } from "@/chat/data/chat-queries";

const seeded = () => {
  const client = new QueryClient();
  client.setQueryData(workspacesQuery.queryKey, []);
  return client;
};

const invalidated = (client: QueryClient) =>
  client.getQueryState(workspacesQuery.queryKey)?.isInvalidated;

describe("chatErrorRule", () => {
  test("a missing workspace-scoped query refreshes the workspaces", () => {
    const client = seeded();
    const key = ["chat", ChatWorkspaceId.make("chws_gone"), "messages"];
    expect(chatErrorRule.notFound?.(key, client)).toBe(true);
    expect(invalidated(client)).toBe(true);
  });

  test("a missing query outside a workspace is left to the toast", () => {
    const client = seeded();
    expect(chatErrorRule.notFound?.(chatKeys.workspaces, client)).toBe(false);
    expect(invalidated(client)).toBe(false);
  });
});
