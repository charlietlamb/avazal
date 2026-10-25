import { Auth } from "@avazal/auth";
import { Membership } from "@avazal/auth/membership";
import { NoOrganization } from "@avazal/schema/errors";
import { Authentication } from "@avazal/schema/principal";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Effect, Layer } from "effect";

export const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.gen(function* () {
    const auth = yield* Auth;
    const membership = yield* Membership;
    return Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const headers = new Headers(request.headers);
      const session = yield* Effect.promise(() =>
        auth.api.getSession({ headers })
      );
      if (!session) {
        return yield* new HttpApiError.Unauthorized();
      }
      const userId = session.user.id;
      const active = session.session.activeOrganizationId;
      const organizationId = yield* membership.resolve(userId, active);
      if (!organizationId) {
        return yield* new NoOrganization();
      }
      if (organizationId !== active) {
        yield* Effect.promise(() =>
          auth.api.setActiveOrganization({ headers, body: { organizationId } })
        );
        yield* Effect.logInfo("session organization healed").pipe(
          Effect.annotateLogs({ userId, organizationId, previous: active })
        );
      }
      return { userId, organizationId };
    });
  })
);
