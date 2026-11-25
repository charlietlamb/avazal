import { expect, test } from "bun:test";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { chatKeys, isFileTasksKey, isSidebarKey } from "@/chat/data/chat-keys";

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
    isSidebarKey(chatKeys.activity(workspace, "all")),
  ]).toEqual([true, false]);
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

test("list activity refreshes source and comments, not saved view preferences", () => {
  const source = chatKeys.tasks(workspace, conversation, "F_list");
  const matches = isFileTasksKey(workspace, "F_list");
  expect(matches(source)).toBe(true);
  expect(matches([...source, "comments", "item"])).toBe(true);
  expect(matches([...source, "view", "open"])).toBe(false);
  expect(matches(chatKeys.tasks(workspace, conversation, "F_other"))).toBe(
    false
  );
  expect(
    matches(
      chatKeys.tasks(ChatWorkspaceId.make("chws_other"), conversation, "F_list")
    )
  ).toBe(false);
});
