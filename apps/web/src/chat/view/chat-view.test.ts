import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { validateChatSearch } from "@/chat/search/chat-search";
import {
  patchChatSearch,
  profileSearch,
  searchFor,
  workspaceSearch,
} from "@/chat/search/chat-search-patches";
import {
  chatView,
  gatedView,
  HOME_VIEW,
  searchView,
} from "@/chat/view/chat-view";

const design = ConversationId.make("chcv_design");
const root = ExternalId.make("1792882206.393000");
const real = ChatWorkspaceId.make("chws_real");
const other = ChatWorkspaceId.make("chws_other");

describe("chat search", () => {
  test("keeps a connect error code next to the view and drops a blank one", () => {
    expect(validateChatSearch({ error: "access_denied", tab: "all" })).toEqual({
      tab: "all",
      error: "access_denied",
    });
    expect(validateChatSearch({ tab: "threads" })).toEqual({});
    expect(validateChatSearch({ error: "" })).toEqual({});
  });

  test("a conversation wins over the activity tab and keeps its thread", () => {
    const search = validateChatSearch({
      conversation: "chcv_design",
      thread: "1792882206.393000",
      tab: "all",
      view: "huddles",
    });
    expect(search).toEqual({ conversation: design, thread: root });
    expect(chatView(search)).toEqual({
      kind: "conversation",
      conversationId: design,
      threadId: root,
    });
  });

  test("drops unknown tabs and bad ids, defaulting to unread activity", () => {
    const search = validateChatSearch({
      conversation: "design",
      tab: "reactions",
    });
    expect(search).toEqual({});
    expect(chatView(search)).toEqual({ kind: "activity", tab: "unread" });
  });

  test("OW-27: ?view=owed reopens Owed and Owed writes it back", () => {
    const search = validateChatSearch({ view: "owed", tab: "all" });
    expect(search).toEqual({ view: "owed" });
    expect(chatView(search)).toEqual({ kind: "owed" });
    expect(searchFor({ kind: "owed" })).toEqual({
      conversation: undefined,
      thread: undefined,
      view: "owed",
      tab: undefined,
    });
  });

  test("Owed falls back to the default view only once the assistant is known to be off", () => {
    const owed = chatView(validateChatSearch({ view: "owed" }));
    const later = chatView(validateChatSearch({ view: "later" }));
    expect(gatedView(owed, { assistant: false })).toEqual(HOME_VIEW);
    expect(gatedView(owed, { assistant: true })).toEqual(owed);
    expect(gatedView(owed, undefined)).toEqual(owed);
    expect(gatedView(later, { assistant: false })).toEqual(later);
  });

  test("searchFor clears keys from the previous view", () => {
    expect(searchFor({ kind: "huddles" })).toEqual({
      conversation: undefined,
      thread: undefined,
      view: "huddles",
      tab: undefined,
    });
  });

  test("the workspace survives navigation and switching resets the view", () => {
    const search = validateChatSearch({
      workspace: "chws_real",
      conversation: "chcv_design",
    });
    expect(patchChatSearch({ kind: "huddles" })(search)).toEqual({
      workspace: real,
      conversation: undefined,
      thread: undefined,
      view: "huddles",
      tab: undefined,
    });
    expect(workspaceSearch(other)(search)).toEqual({
      workspace: other,
      pane: undefined,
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
      ...searchView("refund northwind"),
      type: "files",
    });
    expect(searchFor(searchView())).toMatchObject({
      view: "search",
      q: undefined,
      type: undefined,
      from: undefined,
      date: undefined,
    });
  });

  test("search filters round-trip through the URL and junk is dropped", () => {
    const search = validateChatSearch({
      view: "search",
      q: "launch",
      from: "U0MAYA",
      in: "chcv_design",
      date: "2026-03-01..2026-03-31",
      sort: "newest",
    });
    const view = chatView(search);
    expect(view).toEqual({
      kind: "search",
      query: "launch",
      type: "all",
      filters: {
        from: maya,
        in: design,
        date: "2026-03-01..2026-03-31",
        sort: "newest",
      },
    });
    expect(searchFor(view)).toMatchObject(search);
    expect(
      validateChatSearch({ view: "search", date: "2026-02-31..", sort: "x" })
    ).toEqual({ view: "search" });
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

  test("an open object pane closes the thread, and a profile closes the object pane", () => {
    expect(
      validateChatSearch({ conversation: design, thread: root, pane: "mthr_1" })
        .thread
    ).toBeUndefined();
    expect(profileSearch(maya)({ tab: "dms", pane: "mthr_1" })).toEqual({
      tab: "dms",
      profile: maya,
      thread: undefined,
      pane: undefined,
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
  test("opening a thread replaces a profile or object pane", () => {
    const next = patchChatSearch({
      kind: "conversation",
      conversationId: design,
      threadId: root,
    })({ profile: maya, pane: "mthr_1" });
    expect(next.profile).toBeUndefined();
    expect(next.pane).toBeUndefined();
  });
});
