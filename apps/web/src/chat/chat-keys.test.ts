import { expect, test } from "bun:test";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import {
  chatKeys,
  isActivityKey,
  isMessagesKey,
  isSidebarKey,
  isWorkspaceKey,
} from "@/chat/chat-keys";

const workspace = ChatWorkspaceId.make("chws_a");
const conversation = ConversationId.make("chcv_a");

test("omitted parts make a prefix, null parts stay in the key", () => {
  const keys: readonly (readonly unknown[])[] = [
    chatKeys.messages(workspace),
    chatKeys.messages(workspace, conversation),
    chatKeys.replies(workspace, conversation, null),
  ];
  expect(keys).toEqual([
    ["chat", "chws_a", "messages"],
    ["chat", "chws_a", "messages", "chcv_a"],
    ["chat", "chws_a", "replies", "chcv_a", null],
  ]);
});

test("scope predicates read the key shape", () => {
  expect([
    isSidebarKey(chatKeys.sidebar(workspace)),
    isMessagesKey(chatKeys.messages(workspace, conversation)),
    isActivityKey(chatKeys.activity(workspace, "all")),
    isActivityKey(chatKeys.sidebar(workspace)),
    isWorkspaceKey(chatKeys.emoji(workspace), workspace),
    isWorkspaceKey(chatKeys.workspaces, workspace),
  ]).toEqual([true, true, true, false, true, false]);
});

test("snippet text and reading position keep their key shapes", () => {
  expect(chatKeys.snippet("https://files/a.txt")).toEqual([
    "chat",
    "snippet",
    "https://files/a.txt",
  ]);
  expect(chatKeys.readingPosition("chcv_a:latest")).toEqual([
    "chat-reading",
    "chcv_a:latest",
  ]);
});
