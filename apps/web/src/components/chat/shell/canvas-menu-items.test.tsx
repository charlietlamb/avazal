import { describe, expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { DocumentId } from "@avazal/schema/documents/documents";
import type { ChatSearch } from "@/chat/view/chat-view";
import {
  canvasGroups,
  UNTITLED_CANVAS,
} from "@/components/chat/shell/canvas-menu-items";

const WORKSPACE = ChatWorkspaceId.make("chws_one");
const GENERAL = ConversationId.make("chcv_general");
const GONE = ConversationId.make("chcv_gone");

const general = { id: GENERAL, name: "general" } as Conversation;

const group = () => {
  const opened: ChatSearch[] = [];
  const [built, lists] = canvasGroups({
    conversations: new Map([[GENERAL, general]]),
    directory: {
      canvases: [
        {
          kind: "list",
          fileId: ExternalId.make("F0TODO"),
          title: "Todo",
          conversationId: GENERAL,
          documentId: null,
        },
        {
          kind: "canvas",
          fileId: ExternalId.make("F0PLAN"),
          title: "Launch plan",
          conversationId: GENERAL,
          documentId: null,
        },
        {
          kind: "canvas",
          fileId: ExternalId.make("F0BLANK"),
          title: null,
          conversationId: GONE,
          documentId: DocumentId.make("doc_blank"),
        },
      ],
    },
    open: (search) => opened.push(search),
    titleOf: (conversation) => `#${conversation.name}`,
    workspaceId: WORKSPACE,
  });
  if (built === undefined || lists === undefined) {
    throw new Error("expected a canvas group and a list group");
  }
  return { built, lists, opened };
};

describe("canvasGroups", () => {
  test("lists every canvas for typed queries with its channel, keyed like its connected document", () => {
    const { built } = group();
    expect([
      built.heading,
      built.shown,
      built.items.map((item) => [item.key, item.label, item.hint]),
    ]).toEqual([
      "Canvases",
      "searching",
      [
        ["canvas:chws_one:F0PLAN", "Launch plan", "Canvas in #general"],
        ["document:doc_blank", UNTITLED_CANVAS, "Canvas"],
      ],
    ]);
  });

  test("matches on the word canvas and the channel name", () => {
    expect(group().built.items[0]?.keywords).toEqual([
      "Launch plan",
      "#general",
      "canvas",
    ]);
  });

  test("opens the canvas panel in its conversation", () => {
    const { built, opened } = group();
    built.items[0]?.onSelect();
    expect(opened.map((search) => [search.conversation, search.panel])).toEqual(
      [[GENERAL, "canvas:F0PLAN"]]
    );
  });

  test("lists Slack lists in their own group that opens the list panel", () => {
    const { lists, opened } = group();
    expect([
      lists.heading,
      lists.shown,
      lists.items.map((item) => [item.key, item.label, item.hint]),
      lists.items[0]?.keywords,
    ]).toEqual([
      "Lists",
      "searching",
      [["list:chws_one:F0TODO", "Todo", "List in #general"]],
      ["Todo", "#general", "list"],
    ]);
    lists.items[0]?.onSelect();
    expect(opened.map((search) => [search.conversation, search.panel])).toEqual(
      [[GENERAL, "list:F0TODO"]]
    );
  });
});
