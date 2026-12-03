import { describe, expect, test } from "bun:test";
import { TriggerLimit } from "@avazal/schema/ambient/triggers/errors";
import { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import {
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Schema } from "effect";
import { refusalOf } from "../../src/assistant/dm-describe";

const memberAs = (role: "admin" | "member") =>
  Member.make({
    userId: UserId.make("usr_ada"),
    organizationId: OrganizationId.make("org_acme"),
    memberId: MemberId.make("mem_ada"),
    role,
  });

const draftOf = (scope: "team" | "personal") =>
  Schema.decodeUnknownSync(TriggerDraft)({
    name: "Bug posts",
    scope,
    when: {
      sources: [
        {
          _tag: "Message",
          conditions: [
            { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
          ],
        },
      ],
    },
    agent: { _tag: "Avazal" },
    prompt: "Post it.",
    routes: [{ _tag: "Channel", conversationId: "chcv_private", mode: "post" }],
  });

const forbidden = new HttpApiError.Forbidden();

describe("refusalOf", () => {
  test("a team rule refused for a member who isn't an admin says admins only", () => {
    expect(refusalOf(memberAs("member"), draftOf("team"), forbidden)).toBe(
      "only workspace admins can save team rules"
    );
  });

  test("a route guard's Forbidden on a personal rule, or for an admin, names the conversations", () => {
    expect(refusalOf(memberAs("member"), draftOf("personal"), forbidden)).toBe(
      "you can't post to one of those conversations"
    );
    expect(refusalOf(memberAs("admin"), draftOf("team"), forbidden)).toBe(
      "you can't post to one of those conversations"
    );
  });

  test("any other refusal keeps its own message", () => {
    expect(
      refusalOf(
        memberAs("member"),
        draftOf("personal"),
        new TriggerLimit({ message: "You have 20 rules already." })
      )
    ).toBe("You have 20 rules already.");
  });
});
