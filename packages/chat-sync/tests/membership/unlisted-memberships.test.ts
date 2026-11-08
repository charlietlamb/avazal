import { expect, test } from "bun:test";
import type { ChatChange } from "@avazal/chat/domain/changes";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  listedFor,
  unlistedMemberships,
} from "../../src/domain/unlisted-memberships";

const at = new Date("2026-11-02T12:00:00Z");
const me = ExternalId.make("U0ME");
const other = ExternalId.make("U0OTHER");
const joined = ["C0KEPT", "C0GONE"].map((id) => ({
  externalId: ExternalId.make(id),
}));

const membership = (
  conversationId: string,
  memberId: ExternalId,
  state: "joined" | "left"
): ChatChange => ({
  _tag: "MembershipSet",
  conversationId: ExternalId.make(conversationId),
  memberId,
  state,
  at,
});

test("only the account's own joins count as listed", () => {
  expect(
    listedFor(
      [
        membership("C0KEPT", me, "joined"),
        membership("C0OTHER", other, "joined"),
        membership("C0LEFT", me, "left"),
      ],
      me
    )
  ).toEqual(["C0KEPT"]);
});

test("a joined conversation the provider no longer lists is left", () => {
  expect(
    unlistedMemberships({
      at,
      joined,
      listed: new Set(["C0KEPT"]),
      memberId: me,
    })
  ).toEqual([
    {
      _tag: "MembershipSet",
      conversationId: ExternalId.make("C0GONE"),
      memberId: me,
      state: "left",
      at,
    },
  ]);
});

test("an empty listing leaves nothing", () => {
  expect(
    unlistedMemberships({ at, joined, listed: new Set(), memberId: me })
  ).toEqual([]);
});
