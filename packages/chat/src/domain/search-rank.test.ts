import { describe, expect, test } from "bun:test";
import { parseSearchQuery } from "@avazal/crypto/search-query";
import { rankByRelevance } from "./search-rank";

const DAY = 24 * 60 * 60 * 1000;

const hit = (id: string, days: number, tokens: string, own = false) => ({
  id,
  own,
  sentAt: new Date(100 * DAY - days * DAY),
  tokens: tokens.split(" "),
});

const ranked = (query: string, hits: ReturnType<typeof hit>[]) =>
  rankByRelevance(hits, parseSearchQuery(query)).map((entry) => entry.id);

describe("rankByRelevance", () => {
  test("more matching terms rank higher at the same age", () => {
    expect(
      ranked("deploy", [
        hit("once", 0, "deploy today"),
        hit("thrice", 0, "deploy deploy deploy"),
      ])
    ).toEqual(["thrice", "once"]);
  });

  test("newer hits outrank older ones with the same terms", () => {
    expect(
      ranked("deploy", [hit("old", 90, "deploy"), hit("new", 1, "deploy")])
    ).toEqual(["new", "old"]);
  });

  test("the viewer's own conversations get a boost", () => {
    expect(
      ranked("deploy", [
        hit("channel", 0, "deploy"),
        hit("dm", 0, "deploy", true),
      ])
    ).toEqual(["dm", "channel"]);
  });

  test("prefix terms count toward frequency", () => {
    expect(
      ranked("depl*", [
        hit("one", 0, "deploy notes"),
        hit("two", 0, "deployed deploying"),
      ])
    ).toEqual(["two", "one"]);
  });
});
