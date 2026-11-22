import { describe, expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { chatStripTab } from "@/chat/tabs/chat-strip-tab";

const WORKSPACE = ChatWorkspaceId.make("chws_one");

const conversation = (kind: Conversation["kind"]): Conversation => ({
  id: ConversationId.make(`chcv_${kind}`),
  workspaceId: WORKSPACE,
  externalId: ExternalId.make(`C_${kind}`),
  kind,
  name: kind,
  topic: null,
  purpose: null,
  dmMemberId: null,
  shared: "none",
  archived: false,
  readOnly: false,
  postingRestricted: false,
  threadsRestricted: false,
  tabs: [],
  huddle: null,
  latestMessageAt: null,
});

describe("chatStripTab", () => {
  test("snapshots the conversation for the shared tab strip", () => {
    expect(
      chatStripTab(conversation("channel"), WORKSPACE, "design", null)
    ).toEqual({
      id: "chcv_channel",
      kind: "chat",
      conversationId: ConversationId.make("chcv_channel"),
      workspaceId: WORKSPACE,
      title: "design",
      glyph: "channel",
      image: null,
    });
  });

  test("gives each conversation view a tab of its own", () => {
    const todos = { kind: "list", fileId: ExternalId.make("F_todos") } as const;
    const messages = chatStripTab(
      conversation("channel"),
      WORKSPACE,
      "team",
      null,
      { key: "messages", label: "Messages", panel: { kind: "messages" } }
    );
    const list = chatStripTab(
      conversation("channel"),
      WORKSPACE,
      "team",
      null,
      {
        key: "list:F_todos",
        label: "Todos",
        panel: todos,
      }
    );
    expect(messages.id).toBe("chcv_channel");
    expect(messages.title).toBe("team");
    expect(list).toMatchObject({
      id: "chcv_channel:list:F_todos",
      conversationId: "chcv_channel",
      panel: "list:F_todos",
      title: "team · Todos",
    });
  });

  test("maps every conversation kind to a glyph", () => {
    const glyphs = (["channel", "private", "dm", "group", "self"] as const).map(
      (kind) => chatStripTab(conversation(kind), WORKSPACE, kind, null).glyph
    );
    expect(glyphs).toEqual(["channel", "private", "person", "group", "person"]);
  });
});
