import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  chatView,
  patchChatSearch,
  searchFor,
  validateChatSearch,
  workspaceSearch,
} from "@/chat/chat-view";

const design = ConversationId.make("chcv_design");
const root = ExternalId.make("1792882206.393000");
const real = ChatWorkspaceId.make("chws_real");
const other = ChatWorkspaceId.make("chws_other");

describe("chat search", () => {
  test("a conversation wins over the activity tab and keeps its thread", () => {
    const search = validateChatSearch({
      conversation: "chcv_design",
      thread: "1792882206.393000",
      tab: "mentions",
      view: "threads",
    });
    expect(search).toEqual({ conversation: design, thread: root });
    expect(chatView(search)).toEqual({
      kind: "conversation",
      conversationId: design,
      threadId: root,
    });
  });

  test("drops unknown tabs and bad ids, defaulting to all activity", () => {
    const search = validateChatSearch({
      conversation: "design",
      tab: "reactions",
    });
    expect(search).toEqual({});
    expect(chatView(search)).toEqual({ kind: "activity", tab: "all" });
  });

  test("searchFor clears keys from the previous view", () => {
    expect(searchFor({ kind: "threads" })).toEqual({
      conversation: undefined,
      thread: undefined,
      view: "threads",
      tab: undefined,
    });
  });

  test("the workspace survives navigation and switching resets the view", () => {
    const search = validateChatSearch({
      workspace: "chws_real",
      conversation: "chcv_design",
    });
    expect(patchChatSearch({ kind: "threads" })(search)).toEqual({
      workspace: real,
      conversation: undefined,
      thread: undefined,
      view: "threads",
      tab: undefined,
    });
    expect(workspaceSearch(other)(search)).toEqual({
      workspace: other,
      conversation: undefined,
      thread: undefined,
      view: undefined,
      tab: undefined,
    });
    expect(validateChatSearch({ workspace: "real" })).toEqual({});
  });
});
