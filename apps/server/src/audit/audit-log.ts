import { Database } from "@avazal/db/client";
import { auditEvents } from "@avazal/db/schema";
import type { AuditQuery } from "@avazal/schema/audit/audit-api";
import { AuditEntry } from "@avazal/schema/audit/audit-event";
import { InvalidCursor, type Page } from "@avazal/schema/public/page";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";

const Cursor = Schema.parseJson(
  Schema.Struct({
    organizationId: Schema.String,
    at: Schema.Date,
    id: Schema.UUID,
  })
);
const invalidCursor = () =>
  new InvalidCursor({ message: "Invalid audit cursor" });

export class AuditLog extends Context.Tag("@avazal/server/AuditLog")<
  AuditLog,
  {
    readonly list: (
      organizationId: string,
      query: AuditQuery
    ) => Effect.Effect<Page<AuditEntry>, InvalidCursor>;
  }
>() {}

export const AuditLogLive = Layer.effect(
  AuditLog,
  Effect.gen(function* () {
    const db = yield* Database;
    const list = Effect.fn("AuditLog.list")(function* (
      organizationId: string,
      query: AuditQuery
    ) {
      const cursor =
        query.cursor === undefined
          ? undefined
          : yield* Schema.decodeUnknown(Cursor)(query.cursor).pipe(
              Effect.mapError(invalidCursor)
            );
      if (cursor !== undefined && cursor.organizationId !== organizationId) {
        return yield* invalidCursor();
      }
      const limit = query.limit ?? 50;
      const rows = yield* Effect.promise(() =>
        db
          .select({
            id: auditEvents.id,
            at: auditEvents.at,
            actor: auditEvents.actor,
            event: auditEvents.event,
          })
          .from(auditEvents)
          .where(
            and(
              eq(auditEvents.organizationId, organizationId),
              query.kind === undefined
                ? undefined
                : eq(auditEvents.kind, query.kind),
              query.actorUserId === undefined
                ? undefined
                : sql`${auditEvents.actor}->>'userId' = ${query.actorUserId}`,
              query.since === undefined
                ? undefined
                : gte(auditEvents.at, query.since),
              query.until === undefined
                ? undefined
                : lte(auditEvents.at, query.until),
              cursor === undefined
                ? undefined
                : sql`(${auditEvents.at}, ${auditEvents.id}) < (${cursor.at.toISOString()}::timestamptz, ${cursor.id})`
            )
          )
          .orderBy(desc(auditEvents.at), desc(auditEvents.id))
          .limit(limit + 1)
      );
      const items = yield* Schema.validate(Schema.Array(AuditEntry))(
        rows.slice(0, limit)
      ).pipe(Effect.orDie);
      const last = items.at(-1);
      return {
        items,
        nextCursor:
          rows.length > limit && last !== undefined
            ? Schema.encodeSync(Cursor)({
                organizationId,
                at: last.at,
                id: last.id,
              })
            : null,
      };
    });
    return AuditLog.of({ list });
  })
);
