import { describe, expect, test } from "bun:test";
import type { Conversation } from "@avazal/schema/chat";
import type { SidebarRow } from "@avazal/schema/chat-api";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatCommandId } from "@/chat/chat-commands";
import { chatMenuGroups } from "@/chat/chat-menu-items";
import type { ChatView } from "@/chat/chat-view";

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

const ROWS = [
  row("general"),
  row("old", { archived: true }),
  row("Ana, Ben", { kind: "group" }),
  row("design"),
];

const menu = (query: string) => {
  const ran: ChatCommandId[] = [];
  const shown: ChatView[] = [];
  const groups = chatMenuGroups({
    me: null,
    members: new Map(),
    query,
    rows: ROWS,
    run: (id) => ran.push(id),
    show: (view) => shown.push(view),
  });
  return { groups, ran, shown };
};

const labels = (query: string) =>
  menu(query).groups.map((group) => [
    group.heading,
    group.items.map((item) => item.label),
  ]);

describe("chatMenuGroups", () => {
  test("lists chat actions, then channels and DMs as the sidebar shows them", () => {
    expect(labels("")).toEqual([
      [
        "Actions",
        [
          "New message",
          "Activity",
          "Threads",
          "Drafts & sent",
          "Later",
          "Files",
        ],
      ],
      ["Conversations", ["design", "general", "Ana, Ben"]],
      ["Search", []],
    ]);
  });

  test("offers a message search for the typed query that always shows", () => {
    const { groups, shown } = menu("  pricing ");
    const search = groups.at(-1)?.items[0];
    search?.onSelect();
    expect([search?.label, search?.alwaysShown, shown]).toEqual([
      "Search messages for “pricing”",
      true,
      [{ kind: "search", query: "pricing", type: "messages" }],
    ]);
  });

  test("jumps to a conversation and runs chat commands", () => {
    const { groups, ran, shown } = menu("");
    groups[0]?.items[0]?.onSelect();
    groups[1]?.items[0]?.onSelect();
    expect([ran, shown]).toEqual([
      ["chat.newMessage"],
      [
        {
          kind: "conversation",
          conversationId: ConversationId.make("chcv_design"),
          threadId: null,
        },
      ],
    ]);
  });
});
