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
    expect(mayStartLocalRun({ access, ownerId: "owner", requesterId })).toBe(
      expected
    );
  });

  test("defaults to everyone", () => {
    expect(Schema.decodeUnknownSync(LocalRunSettings)({})).toEqual({
      access: "everyone",
    });
  });

  test("rejects unsupported access", () => {
    expect(() =>
      Schema.decodeUnknownSync(LocalRunSettings)({ access: "nobody" })
    ).toThrow();
  });
});
