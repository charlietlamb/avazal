import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { member } from "@avazal/db/schema";
import { Authentication } from "@avazal/schema/mail";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { and, eq } from "drizzle-orm";
import { Effect, Layer } from "effect";

export const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.gen(function* () {
    const auth = yield* Auth;
    const db = yield* Database;
    return Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const session = yield* Effect.promise(() =>
        auth.api.getSession({ headers: new Headers(request.headers) })
      );
      const organizationId = session?.session.activeOrganizationId;
      if (!(session && organizationId)) {
        return yield* new HttpApiError.Unauthorized();
      }
      const [membership] = yield* Effect.promise(() =>
        db
          .select({ id: member.id })
          .from(member)
          .where(
            and(
              eq(member.userId, session.user.id),
              eq(member.organizationId, organizationId)
            )
          )
      );
      if (!membership) {
        return yield* new HttpApiError.Unauthorized();
      }
      return { userId: session.user.id, organizationId };
    });
  })
);
