import { permits } from "@avazal/schema/access/org-permissions";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError, HttpServerResponse } from "@effect/platform";
import { Clock, Effect } from "effect";

export const connectionActor = Effect.gen(function* () {
  const { agent, sessionId, organizationId, userId, role } =
    yield* CurrentMember;
  if (agent || !sessionId || !permits(role, { connection: ["connect"] })) {
    return yield* new HttpApiError.Forbidden();
  }
  return { sessionId, organizationId, userId };
});

export type ConnectionActor = Effect.Effect.Success<typeof connectionActor>;

export const now = Effect.map(
  Clock.currentTimeMillis,
  (milliseconds) => new Date(milliseconds)
);

export const noStoreRedirect = (url: string) =>
  HttpServerResponse.redirect(url, {
    status: 302,
    headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
