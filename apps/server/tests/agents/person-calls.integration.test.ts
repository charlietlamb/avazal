import { expect } from "bun:test";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { HttpServerRequest, HttpServerResponse } from "@effect/platform";
import { Effect, Either, Option, Ref } from "effect";
import { DelegatedMember } from "../../src/public/delegated-member";
import { makePersonCalls } from "../../src/public/public-api";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { signUpAsOwner } from "../worker/worker-harness";

interface Seen {
  readonly member: Option.Option<Member>;
  readonly url: string;
}

const recordingDashboard = (seen: Ref.Ref<readonly Seen[]>) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const member = yield* Effect.serviceOption(DelegatedMember);
    yield* Ref.update(seen, (list) => [...list, { url: request.url, member }]);
    return HttpServerResponse.text("dashboard down", { status: 503 });
  });

const personAndCalls = (slug: string) =>
  Effect.gen(function* () {
    const { owner } = yield* signUpAsOwner(slug);
    const membership = yield* Membership;
    const member = yield* membership
      .lookup(
        UserId.make(owner.userId),
        OrganizationId.make(owner.organizationId)
      )
      .pipe(Effect.flatten, Effect.orDie);
    const seen = yield* Ref.make<readonly Seen[]>([]);
    const calls = yield* makePersonCalls(recordingDashboard(seen));
    return { calls, member, seen };
  }).pipe(Effect.provide(MembershipLive));

it.live(ChatApiHarness, 120_000)("person calls", (it) => {
  it.effect(
    "an operation reaches the dashboard as the member, with no agent",
    () =>
      Effect.gen(function* () {
        const { calls, member, seen } = yield* personAndCalls("person-as");
        const result = yield* Effect.either(
          calls.call(member, { tool: "search_query", input: { q: "invoice" } })
        );
        expect(Either.isLeft(result) && result.left).toMatchObject({
          _tag: "PersonCallFailed",
          tool: "search_query",
          status: 503,
        });
        const [first] = yield* Ref.get(seen);
        expect(first?.url).toContain("invoice");
        expect(Option.getOrUndefined(first?.member ?? Option.none())).toEqual(
          member
        );
        expect(member.agent).toBeUndefined();
      }).pipe(Effect.scoped)
  );

  it.effect(
    "AK-01 a person's askFirst operation is not held for approval and reaches the dashboard as them",
    () =>
      Effect.gen(function* () {
        const { calls, member, seen } = yield* personAndCalls("person-ask");
        yield* Effect.either(
          calls.call(member, {
            tool: "settings_update",
            input: { assistant: { notices: { urgent: { slackDm: true } } } },
          })
        );
        const [first] = yield* Ref.get(seen);
        expect(first?.url).toContain("preferences");
        expect(Option.getOrUndefined(first?.member ?? Option.none())).toEqual(
          member
        );
      }).pipe(Effect.scoped)
  );

  it.effect("an unknown tool fails without reaching the dashboard", () =>
    Effect.gen(function* () {
      const { calls, member, seen } = yield* personAndCalls("person-unknown");
      const result = yield* Effect.either(
        calls.call(member, { tool: "admin_drop", input: {} })
      );
      expect(Either.isLeft(result) && result.left).toMatchObject({
        _tag: "PersonCallFailed",
        tool: "admin_drop",
        status: 404,
      });
      expect(yield* Ref.get(seen)).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect("an agent-key tool fails for a person", () =>
    Effect.gen(function* () {
      const { calls, member } = yield* personAndCalls("person-me");
      const result = yield* Effect.either(
        calls.call(member, { tool: "me_get", input: {} })
      );
      expect(Either.isLeft(result) && result.left._tag).toBe(
        "PersonCallFailed"
      );
    }).pipe(Effect.scoped)
  );
});
