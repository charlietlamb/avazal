import { Database } from "@avazal/db/client";
import { accessEvent } from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import { AccessEvent, type ViewSource } from "@avazal/schema/access/events";
import { AccessEventId, type GrantId } from "@avazal/schema/access/ids";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Principal } from "@avazal/schema/principal";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";

const RETENTION = Duration.days(365);
const PRUNE_BATCH = 1000;
const HISTORY_LIMIT = 50;

interface Entry {
  readonly actor: Option.Option<Principal>;
  readonly objectId: string;
  readonly organizationId: string;
}

export type AccessRecord =
  | (Entry & {
      readonly action: "granted" | "revoked";
      readonly grantId: GrantId;
    })
  | (Entry & { readonly action: "viewed"; readonly source?: ViewSource });

export interface AccessLogShape {
  readonly history: (
    organizationId: string,
    objectId: string,
    limit?: number
  ) => Effect.Effect<readonly AccessEvent[]>;
  readonly prune: Effect.Effect<number>;
  readonly record: (entry: AccessRecord) => Effect.Effect<void>;
}

export class AccessLog extends Context.Tag("@avazal/access/AccessLog")<
  AccessLog,
  AccessLogShape
>() {}

const query = tracedQuery("AccessLog");
const decodeEvents = Schema.decodeUnknown(Schema.Array(AccessEvent));

const actorColumns = (actor: Option.Option<Principal>) =>
  Option.match(actor, {
    onNone: () => ({ actorUserId: null, actorAgentId: null }),
    onSome: (principal) => ({
      actorUserId: principal.userId,
      actorAgentId:
        principal._tag === "Member" ? (principal.agent?.agentId ?? null) : null,
    }),
  });

export const AccessLogLive = Layer.effect(
  AccessLog,
  Effect.gen(function* () {
    const db = yield* Database;

    const firstView = (
      row: typeof accessEvent.$inferInsert & {
        readonly actorUserId: string | null;
        readonly actorAgentId: string | null;
      }
    ) => {
      const source = row.metadata ? JSON.stringify(row.metadata) : null;
      const sameViewer = and(
        eq(accessEvent.organizationId, row.organizationId),
        eq(accessEvent.objectId, row.objectId),
        eq(accessEvent.action, "viewed"),
        sql`${accessEvent.actorUserId} is not distinct from ${row.actorUserId}::text`,
        sql`${accessEvent.actorAgentId} is not distinct from ${row.actorAgentId}::text`,
        row.actorUserId === null
          ? sql`${accessEvent.metadata} is not distinct from ${source}::jsonb`
          : undefined
      );
      return db.execute(
        sql`insert into ${accessEvent} (id, organization_id, object_id, action, actor_user_id, actor_agent_id, metadata, at)
          select ${row.id}::text, ${row.organizationId}::text, ${row.objectId}::text, 'viewed', ${row.actorUserId}::text, ${row.actorAgentId}::text, ${source}::jsonb, ${row.at.toISOString()}::timestamptz
          where not exists (select 1 from ${accessEvent} where ${sameViewer})`
      );
    };

    const record = Effect.fn("AccessLog.record")(function* (
      entry: AccessRecord
    ) {
      const row = {
        id: yield* makeBrandedId(AccessEventId, "aev"),
        organizationId: entry.organizationId,
        objectId: entry.objectId,
        action: entry.action,
        ...actorColumns(entry.actor),
        grantId: entry.action === "viewed" ? null : entry.grantId,
        metadata: entry.action === "viewed" ? (entry.source ?? null) : null,
        at: new Date(yield* Clock.currentTimeMillis),
      };
      yield* query("record")(() =>
        entry.action === "viewed"
          ? firstView(row)
          : db.insert(accessEvent).values(row)
      );
    });

    const history = Effect.fn("AccessLog.history")(function* (
      organizationId: string,
      objectId: string,
      limit = HISTORY_LIMIT
    ) {
      const rows = yield* query("history")(() =>
        db
          .select({
            id: accessEvent.id,
            action: accessEvent.action,
            objectId: accessEvent.objectId,
            actorUserId: accessEvent.actorUserId,
            actorAgentId: accessEvent.actorAgentId,
            grantId: accessEvent.grantId,
            source: accessEvent.metadata,
            at: accessEvent.at,
          })
          .from(accessEvent)
          .where(
            and(
              eq(accessEvent.organizationId, organizationId),
              eq(accessEvent.objectId, objectId)
            )
          )
          .orderBy(desc(accessEvent.at), desc(accessEvent.id))
          .limit(limit)
      );
      return yield* decodeEvents(rows).pipe(Effect.orDie);
    });

    const pruneBatch = (cutoff: Date) =>
      query("prune")(() =>
        db
          .delete(accessEvent)
          .where(
            inArray(
              accessEvent.id,
              db
                .select({ id: accessEvent.id })
                .from(accessEvent)
                .where(lt(accessEvent.at, cutoff))
                .limit(PRUNE_BATCH)
            )
          )
          .returning({ id: accessEvent.id })
      ).pipe(Effect.map((rows) => rows.length));

    const prune = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const cutoff = new Date(now - Duration.toMillis(RETENTION));
      const { deleted } = yield* Effect.iterate(
        { deleted: 0, last: PRUNE_BATCH },
        {
          while: (state) => state.last === PRUNE_BATCH,
          body: (state) =>
            pruneBatch(cutoff).pipe(
              Effect.map((last) => ({ deleted: state.deleted + last, last }))
            ),
        }
      );
      yield* Effect.logInfo("access events pruned").pipe(
        Effect.annotateLogs({ deleted })
      );
      return deleted;
    }).pipe(Effect.withSpan("AccessLog.prune"));

    return AccessLog.of({ record, history, prune });
  })
);
