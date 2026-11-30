import { describe, expect, test } from "bun:test";
import {
  bestRank,
  labelRank,
  labelRanker,
  MatchTier,
  matchesWords,
  matchSpan,
  rankBy,
} from "./match";
import { growth, LINEAR_GROWTH } from "./testing/growth";

describe("matchesWords", () => {
  test("matches when every search word appears in any order", () => {
    expect([
      matchesWords("james data", "Data room access", "James Wu"),
      matchesWords("remind", "Data room access James Wu"),
      matchesWords("  ", "anything"),
    ]).toEqual([true, false, true]);
  });

  test("matches a conversation by the start of its name or of any word", () => {
    expect([
      matchesWords("gen", "general"),
      matchesWords("chen", "Maya Chen"),
      matchesWords("DESIGN", "design-review"),
      matchesWords("random", "general", null),
    ]).toEqual([true, true, true, false]);
  });
});

describe("matchSpan", () => {
  test("prefers a word start over an earlier match inside a word", () => {
    expect([
      matchSpan("design-reviews", "des"),
      matchSpan("Undesigned design", "des"),
      matchSpan("Undesigned", "des"),
      matchSpan("general", "xyz"),
      matchSpan("general", "  "),
    ]).toEqual([
      { start: 0, end: 3 },
      { start: 11, end: 14 },
      { start: 2, end: 5 },
      null,
      null,
    ]);
  });
});

describe("labelRank", () => {
  test.each<[string, string, MatchTier]>([
    ["Design", "design", MatchTier.exact],
    ["Maya Chen", "maya chen", MatchTier.exact],
    ["design", "des", MatchTier.prefix],
    ["Maya Chen", "maya c", MatchTier.prefix],
    ["Team design", "des", MatchTier.word],
    ["Charlie Lamb", "la cha", MatchTier.word],
    ["dev-webapp", "devweb", MatchTier.initials],
    ["Charlie Lamb", "cl", MatchTier.initials],
    ["devWebApp", "dwa", MatchTier.initials],
    ["Pull request web app", "wa", MatchTier.initials],
    ["Your October invoice is available", "ya", MatchTier.none],
    ["Maya Chen", "ya", MatchTier.infix],
    ["José Álvarez", "alv", MatchTier.word],
    ["Undesigned", "des", MatchTier.infix],
    ["Activity", "des", MatchTier.none],
    ["anything", "  ", MatchTier.none],
  ])("%p for %p", (label, search, tier) => {
    expect(labelRank(label, search)).toBe(tier);
  });
});

describe("bestRank", () => {
  test("takes the best label and skips empty ones", () => {
    const rank = labelRanker("mo");
    expect(bestRank(["Maurice", null, "Mo"], rank)).toBe(MatchTier.exact);
    expect(bestRank([null], rank)).toBe(MatchTier.none);
  });
});

describe("rankBy", () => {
  test("drops matches inside a word when better ones exist", () => {
    expect(
      rankBy(
        ["Undesigned", "Team design", "design review", "design", "Activity"],
        (label) => label,
        "des"
      )
    ).toEqual(["design", "design review", "Team design"]);
  });

  test("falls back to matches inside a word when nothing else matches", () => {
    expect(rankBy(["Undesigned", "Activity"], (label) => label, "des")).toEqual(
      ["Undesigned"]
    );
  });

  test("keeps every item in order for an empty search", () => {
    expect(rankBy(["b", "a"], (label) => label, " ")).toEqual(["b", "a"]);
  });

  test("ranks a long query against many repeated words without backtracking blowup", () => {
    const label = Array.from({ length: 60 }, () => "aaa").join(" ");
    expect(labelRank(label, `${"a".repeat(120)}b`)).toBe(MatchTier.none);
    expect(labelRank(label, "a".repeat(120))).toBe(MatchTier.initials);
    expect(
      growth((scale) => {
        const query = "a".repeat(12 * scale);
        return () => {
          for (let round = 0; round < 20; round += 1) {
            labelRank(label, `${query}b`);
          }
        };
      })
    ).toBeLessThan(LINEAR_GROWTH);
  });

  test("ranks a directory per keystroke in linear time, labelling each member once", () => {
    const directory = (size: number) =>
      Array.from(
        { length: size },
        (_, index) => `Person${index} Tester${index % 97}`
      );
    const keystrokes = "person99"
      .split("")
      .map((_, end, all) => all.slice(0, end + 1).join(""));
    expect(
      growth((scale) => {
        const labels = directory(1000 * scale);
        return () => {
          for (const query of keystrokes) {
            rankBy(labels, (label) => label, query);
          }
        };
      })
    ).toBeLessThan(LINEAR_GROWTH);
    const labels = directory(10_000);
    let labelled = 0;
    const ranked = rankBy(
      labels,
      (label) => {
        labelled += 1;
        return label;
      },
      "person99"
    );
    expect(labelled).toBe(labels.length);
    expect(ranked[0]).toBe("Person99 Tester2");
  });
});
