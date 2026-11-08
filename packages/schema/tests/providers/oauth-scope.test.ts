import { describe, expect, test } from "bun:test";
import { scopeList, scopeSet } from "../../src/providers/oauth-scope";

describe("stored OAuth scopes", () => {
  test.each([
    [null, []],
    [undefined, []],
    ["", []],
    ["chat:write", ["chat:write"]],
    ["chat:write,users:read", ["chat:write", "users:read"]],
    ["a b", ["a", "b"]],
    [" a,\tb\n c, ", ["a", "b", "c"]],
  ])("%p parses to %p", (scope, expected) => {
    expect(scopeList(scope)).toEqual(expected);
    expect([...scopeSet(scope)]).toEqual(expected);
  });
});
