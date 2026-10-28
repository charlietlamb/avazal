import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  chatView,
  linkedSearch,
  patchChatSearch,
  profileSearch,
  searchFor,
  validateChatSearch,
  workspaceSearch,
} from "@/chat/chat-view";

const design = ConversationId.make("chcv_design");
const root = ExternalId.make("1792882206.393000");
const real = ChatWorkspaceId.make("chws_real");
const other = ChatWorkspaceId.make("chws_other");

describe("chat search", () => {
  test("keeps a connect error code next to the view and drops a blank one", () => {
    expect(
      validateChatSearch({ error: "access_denied", tab: "mentions" })
    ).toEqual({ tab: "mentions", error: "access_denied" });
    expect(validateChatSearch({ error: "" })).toEqual({});
  });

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
      linked: undefined,
      conversation: undefined,
      thread: undefined,
      view: undefined,
      tab: undefined,
      profile: undefined,
    });
    expect(validateChatSearch({ workspace: "real" })).toEqual({});
  });
});

describe("directory, search and panes", () => {
  const maya = ExternalId.make("U0MAYA");

  test("directory tabs default to people and drop unknown tabs", () => {
    expect(chatView(validateChatSearch({ view: "directory" }))).toEqual({
      kind: "directory",
      tab: "people",
    });
    expect(
      chatView(validateChatSearch({ view: "directory", dir: "groups" }))
    ).toEqual({ kind: "directory", tab: "groups" });
    expect(validateChatSearch({ view: "directory", dir: "bots" })).toEqual({
      view: "directory",
    });
  });

  test("search keeps the query and a non-default type", () => {
    const search = validateChatSearch({
      view: "search",
      q: "refund northwind",
      type: "files",
    });
    expect(search).toEqual({
      view: "search",
      q: "refund northwind",
      type: "files",
    });
    expect(chatView(search)).toEqual({
      kind: "search",
      query: "refund northwind",
      type: "files",
    });
    expect(
      searchFor({ kind: "search", query: "", type: "messages" })
    ).toMatchObject({
      view: "search",
      q: undefined,
      type: undefined,
    });
  });

  test("details only stick to a conversation; a profile sticks to any view", () => {
    expect(
      validateChatSearch({ conversation: "chcv_design", details: "members" })
    ).toEqual({ conversation: design, details: "members" });
    expect(
      validateChatSearch({ details: "members", profile: "U0MAYA" })
    ).toEqual({
      profile: maya,
    });
  });

  test("one side pane at a time: a profile wins over a linked object", () => {
    expect(
      validateChatSearch({ linked: "/?thread=thr_1", tab: "dms" })
    ).toEqual({
      tab: "dms",
      linked: "/?thread=thr_1",
    });
    expect(
      validateChatSearch({ linked: "/?thread=thr_1", profile: "U0MAYA" })
    ).toEqual({ profile: maya });
    expect(
      validateChatSearch({ linked: "/calendar?date=soon&event=e1" })
    ).toEqual({});
    expect(
      linkedSearch({ kind: "mail-thread", threadId: "thr_2" })({ tab: "dms" })
    ).toEqual({ tab: "dms", profile: undefined, linked: "/?thread=thr_2" });
    expect(profileSearch(maya)({ tab: "dms" })).toEqual({
      tab: "dms",
      profile: maya,
      linked: undefined,
    });
  });
});

describe("side pane ownership", () => {
  const maya = ExternalId.make("U0MAYA");
  test("opening a profile replaces a thread", () => {
    expect(
      profileSearch(maya)({ conversation: design, thread: root }).thread
    ).toBeUndefined();
    expect(
      validateChatSearch({ conversation: design, thread: root, profile: maya })
        .thread
    ).toBeUndefined();
  });
  test("opening a thread replaces a profile or linked pane", () => {
    const next = patchChatSearch({
      kind: "conversation",
      conversationId: design,
      threadId: root,
    })({ profile: maya, linked: "/?thread=thr_1" });
    expect(next.profile).toBeUndefined();
    expect(next.linked).toBeUndefined();
  });
  test("opening a linked object replaces a thread", () => {
    expect(
      linkedSearch({ kind: "mail-thread", threadId: "thr_1" })({
        conversation: design,
        thread: root,
      }).thread
    ).toBeUndefined();
  });
});
