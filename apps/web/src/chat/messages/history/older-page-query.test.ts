import { describe, expect, test } from "bun:test";
import type { MessagePage } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { freshOlderPage } from "@/chat/messages/history/older-page-query";

const workspaceId = ChatWorkspaceId.make("chws_one");
const conversationId = ConversationId.make("chcv_load");
const before = ExternalId.make("1800000000.000100");
const page = { messages: [], hasOlder: true } as unknown as MessagePage;

const seeded = () => {
  const client = new QueryClient();
  client.setQueryData(
    chatKeys.olderPage(workspaceId, conversationId, before),
    page
  );
  return client;
};

describe("older page cache", () => {
  test("hands back a prefetched page for the same cursor", () => {
    const client = seeded();
    expect(freshOlderPage(client, workspaceId, conversationId, before)).toBe(
      page
    );
    expect(
      freshOlderPage(
        client,
        workspaceId,
        conversationId,
        ExternalId.make("1800000001.000100")
      )
    ).toBeUndefined();
  });

  test("skips a page a live event marked stale", async () => {
    const client = seeded();
    await client.invalidateQueries({
      queryKey: chatKeys.messages(workspaceId, conversationId),
    });
    expect(
      freshOlderPage(client, workspaceId, conversationId, before)
    ).toBeUndefined();
  });
});
