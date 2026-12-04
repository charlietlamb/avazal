import { Database } from "@avazal/db/client";
import { accessGrant, chatConversation, member } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { NotPermitted } from "@avazal/schema/access/errors";
import { GrantId } from "@avazal/schema/access/ids";
import type { Level } from "@avazal/schema/access/level";
import type { Grantee, ShareableRef } from "@avazal/schema/access/object-ref";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Match, Option } from "effect";
import { Access } from "./access";
import { AccessLog } from "./access-log";
import {
  GrantLimit,
  GrantNotFound,
  InvalidGrantee,
  type NotVisible,
} from "./domain/errors";
import {
  encodeTarget,
  granteeKey,
  type StoredGrant,
  toStoredGrant,
} from "./repositories/grant-row";

export interface StoredGrantList {
  readonly grants: readonly StoredGrant[];
  readonly level: Level;
}

export interface GrantsShape {
  readonly list: (
    member: Member,
    ref: ShareableRef
  ) => Effect.Effect<StoredGrantList, NotVisible | NotPermitted>;
  readonly revoke: (
    member: Member,
    grantId: GrantId
  ) => Effect.Effect<StoredGrant, NotPermitted | GrantNotFound>;
  readonly share: (
    member: Member,
    ref: ShareableRef,
    to: Grantee,
    level: Level
  ) => Effect.Effect<
    StoredGrant,
    NotVisible | NotPermitted | InvalidGrantee | GrantLimit
  >;
}

export class Grants extends Context.Tag("@avazal/access/Grants")<
  Grants,
  GrantsShape
>() {}

export interface GrantLimits {
  readonly maxLiveGrants: number;
}

const query = tracedQuery("Grants");

const live = (organizationId: string, objectId: string) =>
  and(
    eq(accessGrant.organizationId, organizationId),
    eq(accessGrant.objectId, objectId),
    isNull(accessGrant.revokedAt)
  );

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const grantsLayer = (limits: GrantLimits = { maxLiveGrants: 50 }) =>
  Layer.effect(
    Grants,
    Effect.gen(function* () {
      const db = yield* Database;
      const access = yield* Access;
      const log = yield* AccessLog;

      const exists = (rows: readonly unknown[]) => rows.length > 0;

      const granteeExists = (by: Member, to: Grantee) =>
        Match.value(to).pipe(
          Match.tagsExhaustive({
            Organization: () => Effect.succeed(true),
            Person: ({ userId }) =>
              userId === by.userId
                ? Effect.succeed(false)
                : query("person")(() =>
                    db
                      .select({ one: sql`1` })
                      .from(member)
                      .where(
                        and(
                          eq(member.organizationId, by.organizationId),
                          eq(member.userId, userId)
                        )
                      )
                      .limit(1)
                  ).pipe(Effect.map(exists)),
            Conversation: ({ conversationId }) =>
              query("conversation")(() =>
                db
                  .select({ one: sql`1` })
                  .from(chatConversation)
                  .where(
                    and(
                      eq(chatConversation.organizationId, by.organizationId),
                      eq(chatConversation.id, conversationId)
                    )
                  )
                  .limit(1)
              ).pipe(Effect.map(exists)),
          })
        );

      const slotFree = (by: Member, ref: ShareableRef, key: string) =>
        query("slots")(() =>
          db
            .select({
              live: count(),
              taken: sql<boolean>`coalesce(bool_or(${accessGrant.granteeKey} = ${key}), false)`,
            })
            .from(accessGrant)
            .where(live(by.organizationId, ref.id))
        ).pipe(
          Effect.map(
            ([slots]) =>
              (slots?.taken ?? false) ||
              (slots?.live ?? 0) < limits.maxLiveGrants
          )
        );

      const share = Effect.fn("Grants.share")(
        function* (by: Member, ref: ShareableRef, to: Grantee, level: Level) {
          yield* access.require(by, "share", ref);
          if (!(yield* granteeExists(by, to))) {
            return yield* new InvalidGrantee();
          }
          if (!(yield* slotFree(by, ref, granteeKey(to)))) {
            return yield* new GrantLimit();
          }
          const id = yield* makeBrandedId(GrantId, "grt");
          const createdAt = yield* now;
          const [row] = yield* query("share")(() =>
            db
              .insert(accessGrant)
              .values({
                id,
                organizationId: by.organizationId,
                ...encodeTarget({ ref, to }),
                level,
                grantedBy: by.userId,
                createdAt,
              })
              .onConflictDoUpdate({
                target: [
                  accessGrant.organizationId,
                  accessGrant.objectId,
                  accessGrant.granteeKey,
                ],
                targetWhere: sql`${accessGrant.revokedAt} is null`,
                set: { level },
              })
              .returning()
          );
          const grant = yield* toStoredGrant(row ?? {});
          yield* log.record({
            action: "granted",
            organizationId: by.organizationId,
            objectId: ref.id,
            actor: Option.some(by),
            grantId: grant.id,
          });
          return grant;
        },
        (effect, by) =>
          Effect.annotateLogs(effect, { organizationId: by.organizationId })
      );

      const revoke = Effect.fn("Grants.revoke")(
        function* (by: Member, grantId: GrantId) {
          const notFound = new GrantNotFound({ grantId });
          const [row] = yield* query("find")(() =>
            db
              .select()
              .from(accessGrant)
              .where(
                and(
                  eq(accessGrant.id, grantId),
                  eq(accessGrant.organizationId, by.organizationId),
                  isNull(accessGrant.revokedAt)
                )
              )
          );
          if (row === undefined) {
            return yield* notFound;
          }
          const grant = yield* toStoredGrant(row);
          yield* access
            .require(by, "share", grant.ref)
            .pipe(Effect.catchTag("NotVisible", () => notFound));
          const at = yield* now;
          const revoked = yield* query("revoke")(() =>
            db
              .update(accessGrant)
              .set({ revokedAt: at })
              .where(
                and(eq(accessGrant.id, grant.id), isNull(accessGrant.revokedAt))
              )
              .returning({ id: accessGrant.id })
          );
          if (revoked.length === 0) {
            return yield* notFound;
          }
          yield* log.record({
            action: "revoked",
            organizationId: by.organizationId,
            objectId: grant.ref.id,
            actor: Option.some(by),
            grantId: grant.id,
          });
          return grant;
        },
        (effect, by) =>
          Effect.annotateLogs(effect, { organizationId: by.organizationId })
      );

      const list = Effect.fn("Grants.list")(
        function* (by: Member, ref: ShareableRef) {
          const level = yield* access.require(by, "read", ref);
          const rows = yield* query("list")(() =>
            db
              .select()
              .from(accessGrant)
              .where(live(by.organizationId, ref.id))
              .orderBy(asc(accessGrant.createdAt), asc(accessGrant.id))
          );
          const grants = yield* Effect.forEach(rows, toStoredGrant);
          return { level, grants };
        },
        (effect, by) =>
          Effect.annotateLogs(effect, { organizationId: by.organizationId })
      );

      return { share, revoke, list } satisfies GrantsShape;
    })
  );

export const GrantsLive = grantsLayer();
