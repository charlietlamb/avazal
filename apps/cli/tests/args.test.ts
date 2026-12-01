import { describe, expect, test } from "bun:test";
import { Either, Option } from "effect";
import { parseArgs } from "../src/args";
import { findOperation } from "../src/operations";

describe("parseArgs", () => {
  test("no arguments shows help", () => {
    expect(parseArgs([])).toEqual(Either.right({ _tag: "Help" }));
  });

  test("flags and a JSON object merge into the body", () => {
    expect(
      parseArgs([
        "conversations.list",
        '{"tab":"all"}',
        "--limit",
        "5",
        "--unread",
      ])
    ).toEqual(
      Either.right({
        _tag: "Call",
        operation: "conversations.list",
        body: { tab: "all", limit: 5, unread: true },
      })
    );
  });

  test("inline flag values and strings that are not JSON", () => {
    expect(parseArgs(["search.query", "--q=board deck"])).toEqual(
      Either.right({
        _tag: "Call",
        operation: "search.query",
        body: { q: "board deck" },
      })
    );
  });

  test("a bare non-object argument is a usage error", () => {
    expect(Either.isLeft(parseArgs(["me.get", "oops"]))).toBe(true);
  });
});

describe("operations", () => {
  test("every rpc operation resolves by dotted or tool name", () => {
    expect(Option.isSome(findOperation("conversations.list"))).toBe(true);
    expect(Option.isSome(findOperation("conversations_list"))).toBe(true);
    expect(Option.isNone(findOperation("conversations.nope"))).toBe(true);
  });
});
