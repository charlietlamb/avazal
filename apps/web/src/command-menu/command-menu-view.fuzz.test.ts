import { describe, expect, test } from "bun:test";
import { labelRank, MatchTier } from "@avazal/schema/match";
import fc from "fast-check";
import type {
  CommandMenuGroup,
  CommandMenuItem,
} from "@/command-menu/command-menu-types";
import { commandMenuView } from "@/command-menu/command-menu-view";

const FUZZ = { seed: 20_261_129, numRuns: 400 } as const;

const NOOP = () => undefined;

const name = fc.oneof(
  fc.string({ maxLength: 24, unit: "grapheme" }),
  fc.string({ maxLength: 24, unit: "binary" }),
  fc.constantFrom(
    "general",
    "General",
    "design",
    "team-design",
    "🚀 launch",
    "🎉🎉🎉",
    "café",
    "café",
    "日本語チャンネル",
    "ﬁnance",
    "  spaced  out  ",
    "x".repeat(400),
    Array.from({ length: 40 }, () => "aaa").join(" ")
  )
);

const entry = fc.record({ demoted: fc.boolean(), label: name });

const workspace = fc.array(entry, { maxLength: 60 }).chain((entries) =>
  fc.tuple(
    fc.constant(entries),
    fc.oneof(
      name,
      fc.constantFrom(...entries.map(({ label }) => label), "a".repeat(81)),
      fc
        .constantFrom(...entries.map(({ label }) => label), "general")
        .map((label) => label.slice(0, Math.ceil(label.length / 2)))
    )
  )
);

const placesOf = (
  entries: readonly { readonly demoted: boolean; readonly label: string }[]
): readonly CommandMenuGroup[] => [
  {
    heading: "Conversations",
    kind: "places",
    shown: "searching",
    items: entries.map(
      ({ demoted, label }, index): CommandMenuItem => ({
        demoted,
        hint: null,
        icon: null,
        key: `place-${index}`,
        keywords: [label],
        label,
        onSelect: NOOP,
      })
    ),
  },
];

const results = (groups: readonly CommandMenuGroup[], query: string) =>
  commandMenuView({ groups, search: null }, query).sections.flatMap(
    (section) => section.items
  );

const order = (item: CommandMenuItem, query: string) => {
  const rank = labelRank(item.label, query.trim());
  return item.demoted && rank !== MatchTier.exact
    ? rank
    : rank + MatchTier.exact;
};

describe("commandMenuView ranking fuzz", () => {
  test("never throws and returns each place once, at most thirty", () => {
    fc.assert(
      fc.property(workspace, ([entries, query]) => {
        const keys = results(placesOf(entries), query).map((item) => item.key);
        expect(new Set(keys).size).toBe(keys.length);
        expect(keys.length).toBeLessThanOrEqual(30);
      }),
      FUZZ
    );
  });

  test("gives the same results for the same query", () => {
    fc.assert(
      fc.property(workspace, ([entries, query]) => {
        const groups = placesOf(entries);
        const keys = () => results(groups, query).map((item) => item.key);
        expect(keys()).toEqual(keys());
      }),
      FUZZ
    );
  });

  test("puts exact matches first and apps after channels and people", () => {
    fc.assert(
      fc.property(workspace, ([entries, query]) => {
        const groups = placesOf(entries);
        const found = results(groups, query);
        const orders = found.map((item) => order(item, query));
        expect(orders).toEqual(orders.toSorted((a, b) => b - a));
        const exact = groups[0]?.items.some(
          (item) =>
            item.label.trim() === query.trim() &&
            labelRank(item.label, query.trim()) === MatchTier.exact
        );
        if (exact) {
          const top = found[0];
          expect(top && labelRank(top.label, query.trim())).toBe(
            MatchTier.exact
          );
        }
      }),
      FUZZ
    );
  });
});
