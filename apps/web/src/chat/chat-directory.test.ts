import { describe, expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat";
import type { SidebarRow } from "@avazal/schema/chat-api";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { sidebarSections } from "@/chat/chat-directory";

const row = (
  name: string,
  overrides: Partial<Conversation> = {}
): SidebarRow => ({
  conversation: {
    id: ConversationId.make(`chcv_${name}`),
    workspaceId: ChatWorkspaceId.make("chws_one"),
    externalId: ExternalId.make(`C_${name}`),
    kind: "channel",
    name,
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
    ...overrides,
  },
  unread: 0,
  mentions: 0,
  muted: false,
  closed: false,
});

const names = (rows: readonly SidebarRow[]) =>
  rows.map((entry) => entry.conversation.name);

describe("sidebarSections", () => {
  const rows = [
    row("parity"),
    row("old", { archived: true }),
    row("billing"),
    row("maya", { kind: "dm" }),
  ];

  test("hides archived channels and sorts the rest", () => {
    expect(names(sidebarSections(rows).channels)).toEqual([
      "billing",
      "parity",
    ]);
    expect(names(sidebarSections(rows).direct)).toEqual(["maya"]);
  });

  test("keeps an archived channel while it is open", () => {
    expect(
      names(sidebarSections(rows, ConversationId.make("chcv_old")).channels)
    ).toEqual(["billing", "old", "parity"]);
  });
});
