import { Auth } from "@avazal/auth";
import { Membership } from "@avazal/auth/membership/membership";
import { Billing } from "@avazal/billing/ports/billing";
import { AccessPending, NoOrganization } from "@avazal/schema/errors";
import {
  Authentication,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import {
  CalendarAccess,
  GmailAccess,
  type WorkspaceFeature,
} from "@avazal/schema/workspace-features";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Effect, Layer, Option, Schema } from "effect";
import { authorizeRoute } from "../http/required-permissions";
import { DelegatedMember } from "../public/delegated-member";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";

const decodeUserId = Schema.decodeUnknownOption(UserId);
const decodeOrganizationId = Schema.decodeUnknownOption(OrganizationId);

const makeAuthenticate = Effect.gen(function* () {
  const auth = yield* Auth;
  const membership = yield* Membership;
  const billing = yield* Billing;
  return Effect.gen(function* () {
    const delegated = yield* Effect.serviceOption(DelegatedMember);
    if (Option.isSome(delegated)) {
      yield* authorizeRoute(delegated.value.role);
      return delegated.value;
    }
    const request = yield* HttpServerRequest.HttpServerRequest;
    const headers = new Headers(request.headers);
    const session = yield* Effect.promise(() =>
      auth.api.getSession({ headers })
    );
    const userId = Option.flatMap(Option.fromNullable(session), (found) =>
      decodeUserId(found.user.id)
    );
    if (Option.isNone(userId)) {
      return yield* new HttpApiError.Unauthorized();
    }
    const active = decodeOrganizationId(session?.session.activeOrganizationId);
    const resolved = yield* membership.resolve(userId.value, active);
    if (Option.isNone(resolved)) {
      return yield* new NoOrganization();
    }
    const member = resolved.value;
    yield* authorizeRoute(member.role);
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
    return session === null
      ? member
      : { ...member, sessionId: session.session.id };
  });
});

const featureAccess = (feature: WorkspaceFeature) =>
  Effect.gen(function* () {
    const authenticate = yield* makeAuthenticate;
    const features = yield* WorkspaceFeatures;
    return authenticate.pipe(
      Effect.tap((member) => features.require(member.organizationId, feature))
    );
  });

export const AuthenticationLive = Layer.effect(
  Authentication,
  makeAuthenticate
);

export const GmailAccessLive = Layer.effect(
  GmailAccess,
  featureAccess("gmail")
);

export const CalendarAccessLive = Layer.effect(
  CalendarAccess,
  featureAccess("calendar")
);
