import { describe, expect, test } from "bun:test";
import type { SlackSidebarSnapshot } from "@avazal/schema/chat-sidebar-sections";
import {
  churn,
  type Sources,
  sectionOf,
  targetIds,
  unreadExternalRows,
} from "./report";
import type { StoredMembership } from "./stored";

const row = (
  externalId: string,
  overrides: Partial<StoredMembership> = {}
): StoredMembership => ({
  externalId,
  kind: "channel",
  shared: "external",
  archived: false,
  importEnabled: true,
  latestMessageAt: null,
  leftAt: null,
  preview: false,
  closed: false,
  muted: false,
  lastReadAt: new Date("2026-11-01T00:00:00Z"),
  unread: 0,
  othersJoined: 0,
  ...overrides,
});

const sources = (overrides: Partial<Sources> = {}): Sources => ({
  directory: [
    { id: "C1", name: "armature-autumn" },
    { id: "C2", name: "autumn-athena" },
    { id: "C3", name: "autumn-gone" },
  ],
  memberOf: [
    { id: "C1", name: "armature-autumn" },
    { id: "C2", name: "autumn-athena" },
    { id: "C6", name: "general" },
  ],
  stored: [
    row("C1", { unread: 2 }),
    row("C2"),
    row("C3", { unread: 1 }),
    row("C4", { leftAt: new Date("2026-11-02T00:00:00Z"), unread: 3 }),
    row("C5", { preview: true, unread: 3 }),
    row("C6", { shared: "none", unread: 5 }),
  ],
  snapshot: null,
  ...overrides,
});

describe("membership diagnostic report", () => {
  test("lists only joined, shared rows with unread, most unread first", () => {
    expect(
      unreadExternalRows(sources()).map((entry) => entry.externalId)
    ).toEqual(["C1", "C3"]);
  });

  test("finds rows joined in Avazal that Slack's member listing leaves out", () => {
    expect(churn(sources())).toEqual({
      joinedNotListed: ["C3"],
      listedNotJoined: [],
    });
  });

  test("targets named channels, unread rows and unlisted rows once, and reports unknown names", () => {
    expect(
      targetIds(sources(), ["autumn-athena", "armature-autumn", "nope"])
    ).toEqual({
      ids: ["C2", "C1", "C3"],
      missingNames: ["nope"],
    });
  });

  test("names the Slack sidebar sections a channel sits in", () => {
    const snapshot = {
      memberId: "U1",
      lastUpdated: 1,
      sections: [
        {
          externalId: "S1",
          type: "slack_connect",
          name: "External connections",
          emoji: null,
          conversationIds: ["C2"],
        },
      ],
    } as unknown as SlackSidebarSnapshot;
    expect(sectionOf(snapshot, "C2")).toBe(
      "slack_connect:External connections"
    );
    expect(sectionOf(snapshot, "C1")).toBeNull();
  });
});
