import { Database } from "@avazal/db/client";
import { session } from "@avazal/db/schema";
import { ReauthenticationRequired } from "@avazal/schema/organization";
import type { Member } from "@avazal/schema/principal";
import { and, eq, gt } from "drizzle-orm";
import { Clock, Duration, Effect } from "effect";

export const requireFreshSession = (actor: Member) =>
  Effect.gen(function* () {
    if (!actor.sessionId || actor.agent) {
      return yield* new ReauthenticationRequired();
    }
    const db = yield* Database;
    const now = yield* Clock.currentTimeMillis;
    const sessionId = actor.sessionId;
    const [fresh] = yield* Effect.promise(() =>
      db
        .select({ id: session.id })
        .from(session)
        .where(
          and(
            eq(session.id, sessionId),
            eq(session.userId, actor.userId),
            gt(
              session.createdAt,
              new Date(now - Duration.toMillis(Duration.days(1)))
            ),
            gt(session.expiresAt, new Date(now))
          )
        )
    );
    if (!fresh) {
      return yield* new ReauthenticationRequired();
    }
  }).pipe(Effect.withSpan("Account.requireFreshSession"));
