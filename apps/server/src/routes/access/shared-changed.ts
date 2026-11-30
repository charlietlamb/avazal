import type { StoredGrant } from "@avazal/access/repositories/grant-row";
import { Database } from "@avazal/db/client";
import { chatAccount, chatMembership } from "@avazal/db/schema";
import { encodeHintPayload } from "@avazal/mail/domain/hint-payload";
import { MAIL_EVENTS_CHANNEL } from "@avazal/mail/repositories/sync/events";
import type { Member } from "@avazal/schema/principal";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { Effect, Match } from "effect";

export const makeSharedChanged = Effect.gen(function* () {
  const db = yield* Database;

  const joined = (conversationId: string) =>
    Effect.promise(() =>
      db
        .selectDistinct({ userId: chatAccount.userId })
        .from(chatMembership)
        .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
        .where(
          and(
            eq(chatMembership.conversationId, conversationId),
            isNull(chatMembership.leftAt),
            eq(chatAccount.status, "active"),
            isNotNull(chatAccount.userId)
          )
        )
    ).pipe(Effect.map((rows) => rows.flatMap(({ userId }) => userId ?? [])));

  const covered = (grant: StoredGrant) =>
    Match.value(grant.to).pipe(
      Match.tagsExhaustive({
        Person: ({ userId }) =>
          Effect.succeed<readonly string[] | null>([userId]),
        Conversation: ({ conversationId }) => joined(conversationId),
        Organization: () => Effect.succeed(null),
      })
    );

  return Effect.fn("SharedChanged.publish")(function* (
    grant: StoredGrant,
    actor: Member
  ) {
    const grantees = yield* covered(grant);
    const userIds =
      grantees === null ? null : [...new Set([...grantees, actor.userId])];
    yield* Effect.promise(() =>
      db.execute(
        sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, ${encodeHintPayload({
          kind: "shared",
          organizationId: grant.organizationId,
          userIds,
          ref: grant.ref,
        })})`
      )
    );
  });
});
