import { describe, expect, test } from "bun:test";
import type { SidebarRow } from "@avazal/schema/chat/api/read";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { placeHeld } from "@/chat/sidebar/held-place";

const row = (name: string, mentions = 0): SidebarRow => ({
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
  },
  unread: mentions,
  mentions,
  muted: false,
  closed: false,
});

const mentionsFirst = (rows: readonly SidebarRow[]) => [
  { rows: rows.toSorted((left, right) => right.mentions - left.mentions) },
];

describe("placeHeld", () => {
  const opened = row("design", 1);
  const read = row("design");
  const rows = [row("billing"), read];

  test("places rows as they are when nothing is held", () => {
    expect(placeHeld(rows, null, mentionsFirst)[0]?.rows).toEqual(rows);
  });

  test("keeps the open row where it was before it was read", () => {
    const placed = placeHeld(rows, opened, mentionsFirst)[0]?.rows ?? [];
    expect(placed.map((shown) => shown.conversation.name)).toEqual([
      "design",
      "billing",
    ]);
    expect(placed[0]).toBe(read);
  });

  test("lets the open row go once the live list drops it", () => {
    const unreadOnly = (shown: readonly SidebarRow[]) =>
      mentionsFirst(shown.filter((candidate) => candidate.mentions > 0));
    expect(placeHeld(rows, opened, unreadOnly)).toEqual([]);
  });
});
