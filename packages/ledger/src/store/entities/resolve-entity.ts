import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { TRIMMED_TEXT } from "../../api/budget";
import { sourceStatus } from "../../api/sources/wire-kinds";
import { readSourceSummary } from "../../intake/store/source-repository";
import type {
  Entity,
  EntityNotFound,
  EntityQuery,
} from "../../schema/entities-get";
import type { EntityRef } from "../../schema/entity-ref";
import type { StoreUnavailable } from "../../schema/errors";
import type { Format } from "../../schema/ledger-event";
import { SourceKind } from "../../sources/source-kind";
import type { LedgerReader } from "../ledger-db";
import { selectOne } from "../store-call";
import type { ViewerShape } from "../viewer";
import { appliedIdentity } from "../visible";
import type { WorkScope } from "../work-repository";
import { subjectLinks } from "./edge-repository";
import {
  displayOf,
  eventRef,
  missing,
  RELATED_LIMIT,
  requireFound,
  subjectRef,
} from "./entity-shape";
import { type Receipt, receipts } from "./receipt-repository";
import { resolveWork } from "./resolve-work";

const decodeKind = Schema.decodeUnknownSync(SourceKind);

const around = (event: Receipt) =>
  sql`g.from_ref in (${event.id}, ${event.subject}) or g.to_ref in (${event.id}, ${event.subject})`;

interface Resolved {
  readonly edgeFilter?: SQL;
  readonly entity: Entity;
  readonly receipts: readonly Receipt[];
  readonly textOmitted?: boolean;
}

const resolveEvent = (
  db: LedgerReader,
  scope: WorkScope,
  ref: Extract<EntityRef, { kind: "event" }>,
  format: Format
) =>
  Effect.gen(function* () {
    const [event] = yield* receipts(db, scope, sql`e.id = ${ref.id}`, 1);
    if (event === undefined) {
      return yield* missing;
    }
    return {
      entity: {
        ...displayOf(scope.orgId, ref, event.title),
        sourceId: event.source_id,
        subject: subjectRef(event.subject),
        type: event.type,
        seq: event.seq,
        occurredAt: event.occurred_at,
        ...(format === "detailed"
          ? { text: event.text?.slice(0, TRIMMED_TEXT), url: event.url }
          : {}),
      },
      receipts: [event],
      edgeFilter: around(event),
      textOmitted:
        format === "detailed" && (event.text?.length ?? 0) > TRIMMED_TEXT,
    };
  });

export const resolveEntity = (
  db: LedgerReader,
  scope: WorkScope,
  viewer: ViewerShape,
  { ref, format }: EntityQuery & { ref: Exclude<EntityRef, { kind: "link" }> }
): Effect.Effect<
  Resolved,
  EntityNotFound | StoreUnavailable,
  Effect.Effect.Context<ReturnType<typeof receipts>>
> =>
  Effect.gen(function* () {
    const { orgId, asOfSeq } = scope;
    if (ref.kind === "event") {
      return yield* resolveEvent(db, scope, ref, format);
    }
    if (ref.kind === "subject") {
      const events = yield* receipts(
        db,
        scope,
        sql`e.subject = ${ref.id}`,
        RELATED_LIMIT + 1
      );
      const latest = yield* requireFound(Option.fromNullable(events[0]));
      return {
        entity: {
          ...displayOf(orgId, ref, latest.title),
          latestEvent: eventRef(latest.id),
        },
        receipts: events,
        edgeFilter: subjectLinks(scope, ref.id),
      };
    }
    if (ref.kind === "work") {
      return yield* resolveWork(db, scope, ref);
    }
    if (ref.kind === "person") {
      const applied = sql`i.org_id = ${orgId} and i.person_id = ${ref.id} and ${appliedIdentity(asOfSeq)}`;
      if (ref.id !== viewer.person) {
        const identity = yield* selectOne(
          db,
          Schema.Struct({ found: Schema.Boolean }),
          sql`select true as found from ledger.identities i where ${applied} limit 1`
        );
        yield* requireFound(identity);
      }
      return {
        entity: displayOf(orgId, ref, ref.id),
        receipts: yield* receipts(
          db,
          scope,
          sql`exists (select 1 from ledger.identities i where ${applied} and i.actor = e.actor)`,
          RELATED_LIMIT + 1
        ),
      };
    }
    const source = yield* Effect.flatMap(
      readSourceSummary(db, orgId, ref.id),
      requireFound
    );
    const [last] = yield* receipts(db, scope, sql`e.source_id = ${ref.id}`, 1);
    return {
      entity: {
        ...displayOf(orgId, ref, source.name),
        sourceKind: decodeKind(source.kind),
        status: sourceStatus(source),
        ...(last === undefined ? {} : { lastEvent: eventRef(last.id) }),
      },
      receipts: last === undefined ? [] : [last],
    };
  });
