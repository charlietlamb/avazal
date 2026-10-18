import { Auth } from "@avazal/auth";
import { Authentication } from "@avazal/schema/mail";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Effect, Layer } from "effect";

export const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.gen(function* () {
    const auth = yield* Auth;
    return Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const session = yield* Effect.promise(() =>
        auth.api.getSession({ headers: new Headers(request.headers) })
      );
      const organizationId = session?.session.activeOrganizationId;
      if (!(session && organizationId)) {
        return yield* new HttpApiError.Unauthorized();
      }
      return { userId: session.user.id, organizationId };
    });
  })
);
