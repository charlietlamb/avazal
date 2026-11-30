import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { OwedMark } from "./owed";

const decode = Schema.decodeUnknownEither(OwedMark);

describe("OwedMark", () => {
  test("needs until when snoozing", () => {
    expect(Either.isLeft(decode({ mark: "snoozed" }))).toBe(true);
    expect(
      Either.isRight(
        decode({ mark: "snoozed", until: "2026-12-01T09:00:00.000Z" })
      )
    ).toBe(true);
  });

  test("refuses until on any other mark", () => {
    expect(Either.isRight(decode({ mark: "done" }))).toBe(true);
    expect(
      Either.isLeft(
        decode({ mark: "not_mine", until: "2026-12-01T09:00:00.000Z" })
      )
    ).toBe(true);
  });
});
