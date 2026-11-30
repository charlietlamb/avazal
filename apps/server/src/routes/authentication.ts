import { Auth } from "@avazal/auth";
import { Membership } from "@avazal/auth/membership/membership";
import { Billing } from "@avazal/billing/ports/billing";
import { Authentication } from "@avazal/schema/api/authentication";
import { AccessPending, NoOrganization } from "@avazal/schema/errors";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Effect, Layer, Option, Schema } from "effect";
import { DelegatedMember } from "../public/delegated-member";

const decodeUserId = Schema.decodeUnknownOption(UserId);
const decodeOrganizationId = Schema.decodeUnknownOption(OrganizationId);

export const makeSignedIn = Effect.map(Auth, (auth) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const headers = new Headers(request.headers);
    const session = yield* Effect.promise(() =>
      auth.api.getSession({ headers })
    );
    const userId = Option.flatMap(Option.fromNullable(session), (found) =>
      decodeUserId(found.user.id)
    );
    if (session === null || Option.isNone(userId)) {
      return yield* new HttpApiError.Unauthorized();
    }
    return { headers, session, userId: userId.value };
  })
);

export type SignedIn = Effect.Effect.Success<
  Effect.Effect.Success<typeof makeSignedIn>
>;

export const makeMemberOf = Effect.gen(function* () {
  const auth = yield* Auth;
  const membership = yield* Membership;
  const billing = yield* Billing;
  return ({ headers, session, userId }: SignedIn) =>
    Effect.gen(function* () {
      const active = decodeOrganizationId(session.session.activeOrganizationId);
      const resolved = yield* membership.resolve(userId, active);
      if (Option.isNone(resolved)) {
        return yield* new NoOrganization();
      }
      const member = resolved.value;
      if (Option.getOrUndefined(active) !== member.organizationId) {
        yield* Effect.promise(() =>
          auth.api.setActiveOrganization({
            headers,
            body: { organizationId: member.organizationId },
          })
        );
        yield* Effect.logInfo("session organization healed").pipe(
          Effect.annotateLogs({
            userId: member.userId,
            organizationId: member.organizationId,
            previous: Option.getOrNull(active),
          })
        );
      }
      if (!(yield* billing.hasAccess({ id: member.organizationId }))) {
        return yield* new AccessPending();
      }
      return { ...member, sessionId: session.session.id };
    });
});

export const makeAuthenticate = Effect.gen(function* () {
  const signedIn = yield* makeSignedIn;
  const memberOf = yield* makeMemberOf;
  return Effect.gen(function* () {
    const delegated = yield* Effect.serviceOption(DelegatedMember);
    if (Option.isSome(delegated)) {
      return delegated.value;
    }
    return yield* memberOf(yield* signedIn);
  });
});

export const AuthenticationLive = Layer.effect(
  Authentication,
  makeAuthenticate
);
