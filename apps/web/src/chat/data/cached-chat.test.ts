import { expect, test } from "bun:test";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { QueryClient } from "@tanstack/react-query";
import { cachedConversation, keysShowingFile } from "@/chat/data/cached-chat";
import { chatKeys } from "@/chat/data/chat-keys";

const WORKSPACE = "ws" as ChatWorkspaceId;
const ALERTS = "alerts" as ConversationId;

test("a conversation not opened yet is found through the sidebar", () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(chatKeys.sidebar(WORKSPACE), {
    rows: [{ conversation: { id: ALERTS, externalId: "C0ALERTS" } }],
  } as never);
  expect(cachedConversation(queryClient, WORKSPACE, ALERTS)?.externalId).toBe(
    "C0ALERTS" as ExternalId
  );
  expect(
    cachedConversation(queryClient, WORKSPACE, "other" as ConversationId)
  ).toBeUndefined();
});

test("an open conversation comes from its messages", () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(chatKeys.messages(WORKSPACE, ALERTS), {
    conversation: { id: ALERTS, externalId: "C0OPEN" },
  } as never);
  expect(cachedConversation(queryClient, WORKSPACE, ALERTS)?.externalId).toBe(
    "C0OPEN" as ExternalId
  );
});

test("a file change finds every cache showing the file, search hits included", () => {
  const queryClient = new QueryClient();
  const message = { id: "m1", files: [{ id: "F0LIST" }] };
  queryClient.setQueryData(chatKeys.messages(WORKSPACE, ALERTS), {
    messages: [message],
  } as never);
  queryClient.setQueryData(chatKeys.search(WORKSPACE, "todo"), {
    messages: [{ message, source: "slack" }],
  } as never);
  queryClient.setQueryData(chatKeys.search(WORKSPACE, "other"), {
    messages: [{ message: { id: "m2", files: [] }, source: "slack" }],
  } as never);
  expect(
    keysShowingFile(queryClient, WORKSPACE, "F0LIST" as ExternalId)
  ).toEqual([
    chatKeys.messages(WORKSPACE, ALERTS),
    chatKeys.search(WORKSPACE, "todo"),
  ]);
});
