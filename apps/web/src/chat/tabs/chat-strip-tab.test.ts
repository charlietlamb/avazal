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
      id: ConversationId.make("chcv_channel"),
      kind: "chat",
      workspaceId: WORKSPACE,
      title: "design",
      glyph: "channel",
      image: null,
    });
  });

  test("maps every conversation kind to a glyph", () => {
    const glyphs = (["channel", "private", "dm", "group", "self"] as const).map(
      (kind) => chatStripTab(conversation(kind), WORKSPACE, kind, null).glyph
    );
    expect(glyphs).toEqual(["channel", "private", "person", "group", "person"]);
  });
});
