import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { ActorKey } from "../../schema/envelope";
import { AskId, PersonId } from "../../schema/ids";
import { AskKind, AskReason } from "../../schema/inbox";
import { SourceKind } from "../../sources/source-kind";
import { EventRow, eventColumns, Nullable } from "../../store/event-columns";
import { openEvent } from "../../store/event-reader";
import type { LedgerReader } from "../../store/ledger-db";
import { personActors } from "../../store/person-actors";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { appliedIdentity, liveAt, visible } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import type { OpenAsk } from "../facts";
import { placeOf } from "../place";

const AskRow = Schema.Struct({
  ...EventRow.fields,
  ask_id: AskId,
  root: Schema.String,
  addressee: ActorKey,
  asker: ActorKey,
  asker_person: Nullable(PersonId),
  addressee_person: Nullable(PersonId),
  kind: AskKind,
  reason: AskReason,
  source_kind: SourceKind,
});
type AskRow = typeof AskRow.Type;

export type AskFilter =
  | { readonly since: Date; readonly limit: number }
  | { readonly ask: AskId }
  | { readonly roots: readonly string[]; readonly limit: number };

export interface ViewerAsk {
  readonly ask: OpenAsk;
  readonly root: string;
}

const narrowed = (filter: AskFilter): SQL => {
  if ("ask" in filter) {
    return sql`a.id = ${filter.ask} limit 1`;
  }
  if ("roots" in filter) {
    return sql`a.root = any(${textArray(filter.roots)})
      order by a.last_asked_at desc, a.id limit ${filter.limit}`;
  }
  return sql`a.last_asked_at >= ${filter.since.toISOString()}::timestamptz
      order by a.last_asked_at desc, a.id limit ${filter.limit}`;
};

const personOf = (actor: SQL, asOfSeq: number) => sql`(
  select i.person_id from ledger.identities i
  where i.org_id = a.org_id and i.actor = ${actor} and ${appliedIdentity(asOfSeq)} limit 1
)`;

const actorOf = (actor: ActorKey, person: PersonId | undefined) => ({
  actor,
  ...(person === undefined ? {} : { person }),
});

const openAsk = (row: AskRow) =>
  Effect.map(
    openEvent(row, "concise"),
    Option.map(
      ({ event, body }): ViewerAsk => ({
        root: row.root,
        ask: {
          id: row.ask_id,
          kind: row.kind,
          reason: row.reason,
          addressee: actorOf(row.addressee, row.addressee_person),
          asker: actorOf(row.asker, row.asker_person),
          event,
          title: body.title,
          place: placeOf(row.source_kind, row.subject, body.data),
          ...(body.url === undefined ? {} : { openUrl: body.url }),
        },
      })
    )
  );

const askRows = (
  db: LedgerReader,
  { orgId, asOfSeq }: WorkScope,
  addressed: SQL,
  filter: AskFilter
) =>
  select(
    db,
    AskRow,
    sql`select ${eventColumns(orgId, asOfSeq)}, a.id as ask_id, a.root, a.addressee, a.asker,
        ${personOf(sql`a.asker`, asOfSeq)} as asker_person,
        ${personOf(sql`a.addressee`, asOfSeq)} as addressee_person,
        a.kind, a.reason, s.kind as source_kind
      from ledger.asks a
      join ledger.events e on e.org_id = a.org_id and e.id = a.last_event_id
      join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
      where a.org_id = ${orgId} and ${liveAt("a", asOfSeq)} and ${addressed}
        and ${visible(orgId, asOfSeq)}
        and ${narrowed(filter)}`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(rows, openAsk, { concurrency: "unbounded" })
    ),
    Effect.map((opened) => opened.flatMap(Option.toArray))
  );

export const viewerAsks = (
  db: LedgerReader,
  scope: WorkScope,
  person: PersonId,
  filter: AskFilter
) =>
  askRows(
    db,
    scope,
    sql`a.addressee in (${personActors(scope.orgId, person, scope.asOfSeq)})`,
    filter
  );

export const chainAsks = (
  db: LedgerReader,
  scope: WorkScope,
  roots: readonly string[],
  limit: number
) => askRows(db, scope, sql`true`, { roots, limit });
