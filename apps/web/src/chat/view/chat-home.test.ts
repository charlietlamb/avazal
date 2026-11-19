import { describe, expect, test } from "bun:test";
import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { chatHomeSearch, homeChannels } from "@/chat/view/chat-home";

const row = (
  name: string | null,
  overrides: Partial<Conversation> = {}
): SidebarRow => ({
  conversation: {
    id: ConversationId.make(`chcv_${name ?? "dm"}`),
    workspaceId: ChatWorkspaceId.make("chws_one"),
    externalId: ExternalId.make(`C_${name ?? "dm"}`),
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

const ROWS = [
  row("general"),
  row("Team"),
  row("old", { archived: true }),
  row(null, { kind: "dm" }),
];

describe("chatHomeSearch", () => {
  const FIRST = { conversation: ConversationId.make("chcv_general") };

  test("no saved channel opens the first channel", () => {
    expect(chatHomeSearch(null, ROWS)).toEqual(FIRST);
  });

  test("a workspace without channels opens Notifications", () => {
    expect(chatHomeSearch(null, [ROWS[3] as SidebarRow])).toEqual({});
  });

  test("opens the channel matching the saved name, ignoring # and case", () => {
    expect(chatHomeSearch("#team", ROWS)).toEqual({
      conversation: ConversationId.make("chcv_Team"),
    });
  });

  test("falls back to the first channel when the workspace has no such channel", () => {
    expect(chatHomeSearch("random", ROWS)).toEqual(FIRST);
    expect(chatHomeSearch("old", ROWS)).toEqual(FIRST);
  });
});

describe("homeChannels", () => {
  test("lists named, open channels only", () => {
    expect(homeChannels(ROWS).map((channel) => channel.name)).toEqual([
      "general",
      "Team",
    ]);
  });
});
