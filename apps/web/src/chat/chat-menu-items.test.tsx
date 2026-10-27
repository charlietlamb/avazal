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

const menu = () => {
  const ran: ChatCommandId[] = [];
  const shown: ChatView[] = [];
  const groups = chatMenuGroups({
    me: null,
    members: new Map(),
    rows: ROWS,
    run: (id) => ran.push(id),
    show: (view) => shown.push(view),
  });
  return { groups, ran, shown };
};

describe("chatMenuGroups", () => {
  test("splits views from actions and keeps conversations for typed queries", () => {
    expect(
      menu().groups.map((group) => [
        group.heading,
        group.shown ?? "always",
        group.items.map((item) => [item.label, item.hint]),
      ])
    ).toEqual([
      [
        "Go to",
        "always",
        [
          ["Activity", null],
          ["Threads", null],
          ["Later", null],
          ["Drafts & sent", null],
          ["Huddles", null],
        ],
      ],
      ["Actions", "always", [["New message", "C"]]],
      [
        "Conversations",
        "searching",
        [
          ["design", "Channel"],
          ["general", "Channel"],
          ["Ana, Ben", "Group message"],
        ],
      ],
    ]);
  });

  test("marks unread conversations that aren't muted", () => {
    const unread = chatMenuGroups({
      me: null,
      members: new Map(),
      rows: [
        { ...row("design"), unread: 2 },
        { ...row("general"), unread: 4, muted: true },
      ],
      run: () => undefined,
      show: () => undefined,
    })
      .at(-1)
      ?.items.map((item) => [item.label, item.unread]);
    expect(unread).toEqual([
      ["design", true],
      ["general", false],
    ]);
  });

  test("jumps to a conversation and runs chat commands", () => {
    const { groups, ran, shown } = menu();
    groups[1]?.items[0]?.onSelect();
    groups[2]?.items[0]?.onSelect();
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
