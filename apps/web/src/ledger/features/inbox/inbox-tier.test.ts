import { expect, test } from "bun:test";
import { groupByTier, tierOf } from "@/ledger/features/inbox/inbox-tier";
import type { InboxItem, InboxView } from "@/ledger/queries/compose-inbox";

const NOW = Date.parse("2026-12-09T12:00:00Z");
const HOUR = 3_600_000;

const view = (
  ask: string,
  item: Partial<Pick<InboxItem, "stage" | "shownAs" | "action" | "important">>,
  hoursAgo = 1
) =>
  ({
    item: {
      ask,
      stage: "needsYou",
      shownAs: "reply",
      lastAskedAt: new Date(NOW - hoursAgo * HOUR).toISOString(),
      ...item,
    } as InboxItem,
  }) as InboxView;

test.each([
  ["an important reply is now", view("a", { important: 0.6 }), "now"],
  [
    "an important three-day-old review is now",
    view("a", { shownAs: "decide", important: 0.9 }, 72),
    "now",
  ],
  [
    "a minor tell is next",
    view("a", { shownAs: "tell", important: 0.2 }),
    "next",
  ],
  ["an unscored review is next", view("a", { shownAs: "decide" }), "next"],
  ["a reply is next", view("a", { shownAs: "reply" }), "next"],
  ["a week-old tell is later", view("a", { shownAs: "tell" }, 168), "later"],
  ["a blocked asker is now", view("a", { action: "blocking" }), "now"],
  [
    "requested changes are now",
    view("a", { action: "changesRequested", shownAs: "decide" }, 72),
    "now",
  ],
  [
    "an urgent issue is now",
    view("a", { action: "urgentIssue", shownAs: "decide" }),
    "now",
  ],
  [
    "an active issue is next",
    view("a", { action: "inProgressIssue", shownAs: "decide" }),
    "next",
  ],
  [
    "an open PR is later",
    view("a", { action: "openPr", shownAs: "decide" }),
    "later",
  ],
  [
    "a week-old blocker is later",
    view("a", { action: "blocking" }, 168),
    "later",
  ],
  ["waiting is later", view("a", { stage: "waiting" }), "later"],
] as const)("%s", (_, input, tier) => {
  expect(tierOf(input, NOW)).toBe(tier);
});

test("groups keep the server order and drop empty tiers", () => {
  const groups = groupByTier(
    [
      view("reply", {}),
      view("tell", { shownAs: "tell", important: 0.8 }),
      view("decide", { shownAs: "decide", important: 0.7 }),
    ],
    NOW
  );
  expect(
    groups.map(({ tier, views }) => [tier, views.map(({ item }) => item.ask)])
  ).toEqual([
    ["now", ["tell", "decide"]],
    ["next", ["reply"]],
  ]);
});
