import { expect, test } from "bun:test";
import { Schema } from "effect";
import { Member, type Owner, type Session } from "../src/principal";

const scopeOf = (owner: Owner): Session => ({
  organizationId: owner.organizationId,
  userId: owner.userId,
});

test("a decoded member is usable wherever an owner scope is taken", () => {
  const member = Schema.decodeUnknownSync(Member)({
    _tag: "Member",
    userId: "user-1",
    organizationId: "org-1",
    memberId: "member-1",
    role: "admin",
  });

  expect(scopeOf(member)).toEqual({
    organizationId: "org-1",
    userId: "user-1",
  });
});

test("member ids reject blank values", () => {
  expect(
    Schema.decodeUnknownEither(Member)({
      _tag: "Member",
      userId: " ",
      organizationId: "org-1",
      memberId: "member-1",
      role: "member",
    })._tag
  ).toBe("Left");
});
