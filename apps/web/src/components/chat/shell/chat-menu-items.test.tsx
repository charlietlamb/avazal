import { describe, expect, test } from "bun:test";
import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { ChatOrg, Conversation } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ReactElement } from "react";
import type { ChatCommandId } from "@/chat/commands/chat-commands";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import {
  chatMenuGroups,
  conversationGroup,
} from "@/components/chat/shell/chat-menu-items";
import { ConversationMark } from "@/components/chat/shell/conversation-mark";
import { OrgIcon } from "@/components/chat/workspace/org-badge";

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
  const opened: string[] = [];
  const groups = [
    ...chatMenuGroups((id) => ran.push(id)),
    conversationGroup({
      me: null,
      members: new Map(),
      open: (tab) => opened.push(tab.id),
      orgs: new Map(),
      rows: ROWS,
    }),
  ];
  return { groups, opened, ran };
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
          ["Notifications", null],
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

  test("marks muted DMs and personal mentions as unread, but not muted chatter", () => {
    const unread = conversationGroup({
      me: null,
      members: new Map(),
      open: () => undefined,
      orgs: new Map(),
      rows: [
        { ...row("design"), unread: 2 },
        { ...row("general"), unread: 4, muted: true },
        { ...row("mention"), unread: 4, mentions: 1, muted: true },
        { ...row("Ana, Ben", { kind: "group" }), unread: 2, muted: true },
      ],
    }).items.map((item) => [item.label, item.unread]);
    expect(unread).toEqual([
      ["design", true],
      ["general", false],
      ["mention", true],
      ["Ana, Ben", true],
    ]);
  });

  test("marks shared channels with the external org's icon", () => {
    const org: ChatOrg = {
      externalId: ExternalId.make("T_acme"),
      name: "Acme",
      domain: null,
      iconUrl: null,
      isHome: false,
    };
    const icons = conversationGroup({
      me: null,
      members: new Map(),
      open: () => undefined,
      orgs: new Map([[org.externalId, org]]),
      rows: [
        {
          ...row("acme", { shared: "external" }),
          externalOrgIds: [org.externalId],
        },
        row("general"),
      ],
    }).items.map((item) => {
      const mark = item.icon as ReactElement<
        Parameters<typeof ConversationMark>[0]
      >;
      return ConversationMark(mark.props).type;
    });
    expect(icons).toEqual([ConversationIcon, OrgIcon]);
  });

  test("opens a conversation tab and runs chat commands", () => {
    const { groups, opened, ran } = menu();
    groups[1]?.items[0]?.onSelect();
    groups[2]?.items[0]?.onSelect();
    expect([ran, opened]).toEqual([["chat.newMessage"], ["chcv_design"]]);
  });
});
