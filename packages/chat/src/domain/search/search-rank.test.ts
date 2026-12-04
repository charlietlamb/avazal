import { describe, expect, test } from "bun:test";
import { parseSearchQuery } from "@avazal/contracts/search/query";
import { type RankInput, rankByRelevance } from "./search-rank";

const DAY = 24 * 60 * 60 * 1000;

interface Hit extends RankInput {
  readonly id: string;
}

const hit = (
  id: string,
  tokens: string,
  overrides: Partial<RankInput> & { readonly days?: number } = {}
): Hit => ({
  id,
  tokens: tokens.split(" "),
  sentAt: new Date(100 * DAY - (overrides.days ?? 0) * DAY),
  own: false,
  authorAffinity: 0,
  conversationAffinity: 0,
  pinned: false,
  reactions: 0,
  replies: 0,
  ...overrides,
});

const ranked = (query: string, hits: readonly Hit[]) =>
  rankByRelevance(hits, parseSearchQuery(query)).map((entry) => entry.id);

describe("rankByRelevance", () => {
  test("more matching terms rank higher at the same age", () => {
    expect(
      ranked("deploy", [
        hit("once", "deploy today"),
        hit("thrice", "deploy deploy deploy"),
      ])
    ).toEqual(["thrice", "once"]);
  });

  test("term frequency saturates instead of rewarding repetition forever", () => {
    expect(
      ranked("deploy", [
        hit("spam", "deploy deploy deploy deploy deploy deploy", { days: 20 }),
        hit("fresh", "deploy", { days: 0 }),
      ])
    ).toEqual(["fresh", "spam"]);
  });

  test("a short focused message beats a long one with the same matches", () => {
    expect(
      ranked("deploy", [
        hit("long", `deploy ${"filler ".repeat(40).trim()}`),
        hit("short", "deploy now"),
      ])
    ).toEqual(["short", "long"]);
  });

  test("newer hits outrank older ones with the same terms", () => {
    expect(
      ranked("deploy", [
        hit("old", "deploy", { days: 90 }),
        hit("new", "deploy", { days: 1 }),
      ])
    ).toEqual(["new", "old"]);
  });

  test("the viewer's own conversations get a boost", () => {
    expect(
      ranked("deploy", [
        hit("channel", "deploy"),
        hit("dm", "deploy", { own: true }),
      ])
    ).toEqual(["dm", "channel"]);
  });

  test("people and channels the viewer talks to rank higher", () => {
    expect(
      ranked("deploy", [
        hit("stranger", "deploy"),
        hit("teammate", "deploy", { authorAffinity: 30 }),
        hit("home", "deploy", { conversationAffinity: 5 }),
      ])
    ).toEqual(["teammate", "home", "stranger"]);
  });

  test("pins, reactions and replies lift a message", () => {
    expect(
      ranked("deploy", [
        hit("quiet", "deploy"),
        hit("pinned", "deploy", { pinned: true }),
        hit("discussed", "deploy", { reactions: 3, replies: 4 }),
      ])
    ).toEqual(["discussed", "pinned", "quiet"]);
  });

  test("prefix terms count toward frequency", () => {
    expect(
      ranked("depl*", [
        hit("one", "deploy notes"),
        hit("two", "deployed deploying"),
      ])
    ).toEqual(["two", "one"]);
  });
});
