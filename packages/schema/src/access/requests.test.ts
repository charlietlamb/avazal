import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { AccessRequest, AccessRequestInput } from "./requests";

describe("AccessRequestInput", () => {
  const decode = Schema.decodeUnknownEither(AccessRequestInput);

  test("takes an email with an optional referral", () => {
    expect(Either.isRight(decode({ email: "sam@autumn.co" }))).toBe(true);
    expect(
      Either.isRight(
        decode({
          email: "sam@autumn.co",
          sourceObjectId: "lst_01",
          referrerUserId: "user_1",
        })
      )
    ).toBe(true);
  });

  test("rejects a malformed email", () => {
    expect(Either.isLeft(decode({ email: "sam" }))).toBe(true);
  });
});

describe("AccessRequest", () => {
  test("has no denied status", () => {
    expect(
      Either.isLeft(
        Schema.decodeUnknownEither(AccessRequest)({
          id: "areq_1",
          email: "sam@autumn.co",
          status: "denied",
          createdAt: "2026-11-28T10:00:00.000Z",
        })
      )
    ).toBe(true);
  });
});
