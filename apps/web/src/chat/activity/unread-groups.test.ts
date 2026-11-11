import { describe, expect, test } from "bun:test";
import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  FOLDED_BY_DEFAULT,
  neighbourOf,
  openConversationId,
  shownRows,
  unreadCount,
  unreadGroups,
} from "@/chat/activity/unread-groups";

const row = (
  name: string,
  overrides: Partial<Conversation> = {},
  state: Partial<Omit<SidebarRow, "conversation">> = {}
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
    latestMessageAt: new Date(Date.UTC(2026, 10, 10, 9, name.length)),
    ...overrides,
  },
  unread: 0,
  mentions: 0,
  muted: false,
  closed: false,
  ...state,
});

const BOT = ExternalId.make("U_bot");
const MAYA = ExternalId.make("U_maya");
const members = new Map([
  [BOT, { externalId: BOT, kind: "bot" } as Member],
  [MAYA, { externalId: MAYA, kind: "person" } as Member],
]);

const rows = [
  row("general", {}, { unread: 4 }),
  row("ext-northwind", { shared: "external" }, { unread: 12, mentions: 2 }),
  row("maya", { kind: "dm", dmMemberId: MAYA }, { unread: 1 }),
  row("billing-bot", { kind: "dm", dmMemberId: BOT }, { unread: 2 }),
  row("random", {}, { unread: 3, muted: true }),
  row("quiet", {}),
];

const names = (list: readonly SidebarRow[]) =>
  list.map((entry) => entry.conversation.name);

describe("unreadGroups", () => {
  test("splits mentions and DMs, channels, apps and muted", () => {
    expect(
      unreadGroups(rows, members).map((group) => [
        group.kind,
        names(group.rows),
      ])
    ).toEqual([
      ["direct", ["ext-northwind", "maya"]],
      ["channels", ["general"]],
      ["apps", ["billing-bot"]],
      ["muted", ["random"]],
    ]);
  });

  test("drops a conversation once it is read", () => {
    const read = rows.map((entry) =>
      entry.conversation.name === "general" ? { ...entry, unread: 0 } : entry
    );
    expect(
      names(shownRows(unreadGroups(read, members), FOLDED_BY_DEFAULT))
    ).not.toContain("general");
  });

  test("counts unread conversations, leaving muted ones out", () => {
    expect(unreadCount(rows)).toBe(4);
  });

  test("opens the first shown row and steps through neighbours", () => {
    const open = openConversationId(undefined, rows, members);
    expect(open).toBe(ConversationId.make("chcv_ext-northwind"));
    const shown = shownRows(unreadGroups(rows, members), FOLDED_BY_DEFAULT);
    expect(neighbourOf(shown, open, 1)).toBe(ConversationId.make("chcv_maya"));
    expect(neighbourOf(shown, open, -1)).toBeNull();
    expect(names(shown)).not.toContain("random");
  });
});
