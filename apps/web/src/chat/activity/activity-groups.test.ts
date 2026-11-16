import { describe, expect, test } from "bun:test";
import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  activityGroups,
  FOLDED_BY_DEFAULT,
  neighbourOf,
  openConversationId,
  shownRows,
  tabCount,
} from "@/chat/activity/activity-groups";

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

const scope = {
  members,
  threaded: new Set([ConversationId.make("chcv_general")]),
};

const names = (list: readonly SidebarRow[]) =>
  list.map((entry) => entry.conversation.name);

const grouped = (tab: Parameters<typeof activityGroups>[0]) =>
  activityGroups(tab, rows, scope).map((group) => [
    group.kind,
    names(group.rows),
  ]);

describe("activityGroups", () => {
  test("unread splits mentions and DMs, channels, apps and muted", () => {
    expect(grouped("unread")).toEqual([
      ["direct", ["ext-northwind", "maya"]],
      ["channels", ["general"]],
      ["apps", ["billing-bot"]],
      ["muted", ["random"]],
    ]);
  });

  test("the other tabs filter the same list", () => {
    expect(grouped("mentions")).toEqual([["direct", ["ext-northwind"]]]);
    expect(grouped("dms")).toEqual([["direct", ["maya"]]]);
    expect(grouped("threads")).toEqual([["channels", ["general"]]]);
    expect(grouped("all")).toContainEqual(["channels", ["general", "quiet"]]);
  });

  test("drops a conversation once it is read, except on All", () => {
    const read = rows.map((entry) =>
      entry.conversation.name === "general" ? { ...entry, unread: 0 } : entry
    );
    const listed = (tab: Parameters<typeof activityGroups>[0]) =>
      names(
        shownRows(
          activityGroups(tab, read, { members, threaded: new Set() }),
          FOLDED_BY_DEFAULT
        )
      );
    expect(listed("unread")).not.toContain("general");
    expect(listed("all")).toContain("general");
  });

  test("unread lists new thread replies even in read or muted channels", () => {
    const quiet = [
      row("alerts", {}, { muted: true }),
      row("team", {}),
      row("ops", {}),
    ];
    const replied = {
      members,
      threaded: new Set(
        ["alerts", "team"].map((name) => ConversationId.make(`chcv_${name}`))
      ),
    };
    expect(
      activityGroups("unread", quiet, replied).map((group) => [
        group.kind,
        names(group.rows),
      ])
    ).toEqual([["channels", ["alerts", "team"]]]);
    expect(tabCount("unread", quiet, replied)).toBe(2);
    expect(tabCount("threads", quiet, replied)).toBe(2);
  });

  test("counts conversations per tab, leaving muted out of unread", () => {
    expect(tabCount("unread", rows, scope)).toBe(4);
    expect(tabCount("mentions", rows, scope)).toBe(1);
    expect(tabCount("all", rows, scope)).toBeNull();
  });

  test("opens the first shown row and steps through neighbours", () => {
    const open = openConversationId("unread", undefined, rows, scope);
    expect(open).toBe(ConversationId.make("chcv_ext-northwind"));
    const shown = shownRows(
      activityGroups("unread", rows, scope),
      FOLDED_BY_DEFAULT
    );
    expect(neighbourOf(shown, open, 1)).toBe(ConversationId.make("chcv_maya"));
    expect(neighbourOf(shown, open, -1)).toBeNull();
    expect(names(shown)).not.toContain("random");
  });
});
