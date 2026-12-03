import { describe, expect, test } from "bun:test";
import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  type ActivityGroup,
  activityGroups,
  conversationGroups,
  FOLDED_BY_DEFAULT,
  groupItems,
  shownItems,
} from "@/chat/activity/activity-groups";
import {
  activityOpen,
  firstOpen,
  itemKey,
  openKey,
} from "@/chat/activity/activity-open";
import type { ThreadRowModel } from "@/chat/messages/thread-rows";
import type { ShownActivityTab } from "@/chat/view/chat-view";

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
  row("acme", { shared: "external" }, { unread: 5 }),
  row("maya", { kind: "dm", dmMemberId: MAYA }, { unread: 1 }),
  row("billing-bot", { kind: "dm", dmMemberId: BOT }, { unread: 2 }),
  row("random", {}, { unread: 3, muted: true }),
  row("quiet", {}),
];

const thread = (id: string, newReplies: number) =>
  ({
    newReplies,
    thread: {
      conversationId: ConversationId.make("chcv_general"),
      threadId: ExternalId.make(id),
    },
  }) as ThreadRowModel;

const groupsOf = (
  tab: ShownActivityTab,
  listed: readonly SidebarRow[] = rows,
  threads: readonly ThreadRowModel[] = [thread("t1", 2)]
) =>
  activityGroups({
    conversations: conversationGroups(tab, listed, members),
    tab,
    threads,
  });

const shape = (groups: readonly ActivityGroup[]) =>
  groups.map((group) => [group.kind, groupItems(group).map(itemKey)]);

describe("activityGroups", () => {
  test("one list in priority order with threads between DMs and channels", () => {
    expect(shape(groupsOf("unread"))).toEqual([
      ["mentions", ["chcv_ext-northwind"]],
      ["direct", ["chcv_maya"]],
      ["threads", [openKey(thread("t1", 2).thread)]],
      ["channels", ["chcv_general"]],
      ["external", ["chcv_acme"]],
      ["apps", ["chcv_billing-bot"]],
      ["muted", ["chcv_random"]],
    ]);
  });

  test("the DMs filter drops threads, All keeps read conversations", () => {
    expect(shape(groupsOf("dms"))).toEqual([["direct", ["chcv_maya"]]]);
    expect(shape(groupsOf("all"))).toContainEqual([
      "channels",
      ["chcv_general", "chcv_quiet"],
    ]);
  });

  test("a muted and hidden group DM is listed when a message arrives", () => {
    const group = row(
      "group",
      { kind: "group" },
      { closed: true, muted: true }
    );
    const unread = { ...group, unread: 2 };
    for (const tab of ["unread", "dms", "all"] as const) {
      expect(shape(groupsOf(tab, [unread], []))).toEqual([
        ["direct", ["chcv_group"]],
      ]);
      expect(groupsOf(tab, [group], [])).toEqual([]);
    }
  });

  test("archived channels cannot leave unread rows that mark all read skips", () => {
    const archived = row(
      "archive",
      { archived: true },
      { unread: 2, mentions: 1 }
    );
    const muted = row(
      "muted-archive",
      { archived: true },
      { muted: true, unread: 2 }
    );
    expect(groupsOf("unread", [archived, muted], [])).toEqual([]);
  });

  test("caught up, only muted is left and nothing opens", () => {
    const read = rows.map((entry) =>
      entry.muted ? entry : { ...entry, unread: 0, mentions: 0 }
    );
    const groups = groupsOf("unread", read, []);
    expect(groups.map((group) => group.kind)).toEqual(["muted"]);
    expect(firstOpen(groups)).toBeNull();
  });

  test("muted stays folded and out of J / K until opened", () => {
    const shown = shownItems(groupsOf("unread"), FOLDED_BY_DEFAULT).map(
      itemKey
    );
    expect(shown).not.toContain("chcv_random");
    expect(shown[0]).toBe("chcv_ext-northwind");
  });

  test("opens the first item, or a thread when it leads the list", () => {
    expect(firstOpen(groupsOf("unread"))).toEqual({
      conversationId: ConversationId.make("chcv_ext-northwind"),
    });
    const onlyChannels = rows.filter((entry) => !entry.mentions);
    const quietDms = onlyChannels.filter(
      (entry) => entry.conversation.kind !== "dm"
    );
    expect(firstOpen(groupsOf("unread", quietDms))).toEqual(
      thread("t1", 2).thread
    );
  });

  test("a requested conversation or thread wins over the first item", () => {
    const requested = {
      kind: "activity",
      tab: "unread",
      conversationId: ConversationId.make("chcv_general"),
      threadId: ExternalId.make("t9"),
    } as const;
    expect(activityOpen(requested, { rows, members: [] }, null)).toEqual({
      conversationId: requested.conversationId,
      threadId: requested.threadId,
    });
  });
});
