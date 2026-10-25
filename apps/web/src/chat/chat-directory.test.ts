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

  const at = (iso: string) => new Date(iso);
  const preferenceRows: readonly SidebarRow[] = [
    row("parity", { latestMessageAt: at("2026-10-21T09:00:00Z") }),
    {
      ...row("random", { latestMessageAt: at("2026-10-21T11:00:00Z") }),
      muted: true,
    },
    row("billing", { latestMessageAt: at("2026-10-20T09:00:00Z") }),
    row("zed", { kind: "dm", latestMessageAt: at("2026-10-21T08:00:00Z") }),
    row("amy", { kind: "dm", latestMessageAt: at("2026-10-19T08:00:00Z") }),
  ];
  const title = (conversation: Conversation) => conversation.name ?? "";

  test("sorts channels and DMs by most recent message", () => {
    const sections = sidebarSections(preferenceRows, null, {
      hideMuted: false,
      sort: "recent",
      title,
    });
    expect(names(sections.channels)).toEqual(["random", "parity", "billing"]);
    expect(names(sections.direct)).toEqual(["zed", "amy"]);
  });

  test("sorts DMs by their title from A to Z", () => {
    expect(
      names(
        sidebarSections(preferenceRows, null, {
          hideMuted: false,
          sort: "alphabetical",
          title,
        }).direct
      )
    ).toEqual(["amy", "zed"]);
  });

  test("hides muted channels unless one is open", () => {
    const options = { hideMuted: true, sort: "alphabetical", title } as const;
    expect(
      names(sidebarSections(preferenceRows, null, options).channels)
    ).toEqual(["billing", "parity"]);
    expect(
      names(
        sidebarSections(
          preferenceRows,
          ConversationId.make("chcv_random"),
          options
        ).channels
      )
    ).toEqual(["billing", "parity", "random"]);
  });
});
