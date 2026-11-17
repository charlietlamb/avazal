import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { LocalRunSettings, mayStartLocalRun } from "./local-run-access";

describe("local run access", () => {
  test.each([
    ["everyone", "owner", true],
    ["everyone", "teammate", true],
    ["only_me", "owner", true],
    ["only_me", "teammate", false],
  ] as const)("%s with %s requester", (access, requesterId, expected) => {
    expect(
      mayStartLocalRun({ access, members: [], ownerId: "owner", requesterId })
    ).toBe(expected);
  });

  test("defaults to everyone", () => {
    expect(Schema.decodeUnknownSync(LocalRunSettings)({})).toEqual({
      access: "everyone",
      members: [],
    });
  });

  test("rejects unsupported access", () => {
    expect(() =>
      Schema.decodeUnknownSync(LocalRunSettings)({ access: "nobody" })
    ).toThrow();
  });

  test.each([
    [[], "owner", true],
    [[], "teammate", false],
    [["teammate"], "teammate", true],
    [["teammate"], "other", false],
  ] as const)("chosen %j with %s requester", (members, requesterId, expected) => {
    expect(
      mayStartLocalRun({
        access: "chosen",
        members,
        ownerId: "owner",
        requesterId,
      })
    ).toBe(expected);
  });
});
