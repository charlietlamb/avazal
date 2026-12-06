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
  kind: AskKind,
  reason: AskReason,
  source_kind: SourceKind,
});
type AskRow = typeof AskRow.Type;

export type AskFilter =
  | { readonly since: Date; readonly limit: number }
  | { readonly ask: AskId };

export interface ViewerAsk {
  readonly ask: OpenAsk;
  readonly root: string;
}

const narrowed = (filter: AskFilter): SQL =>
  "ask" in filter
    ? sql`a.id = ${filter.ask} limit 1`
    : sql`a.last_asked_at >= ${filter.since.toISOString()}::timestamptz
      order by a.last_asked_at desc, a.id limit ${filter.limit}`;

const askerPerson = (asOfSeq: number) => sql`(
  select i.person_id from ledger.identities i
  where i.org_id = a.org_id and i.actor = a.asker and ${appliedIdentity(asOfSeq)}
)`;

const openAsk = (row: AskRow, person: PersonId) =>
  Effect.map(
    openEvent(row, "concise"),
    Option.map(
      ({ event, body }): ViewerAsk => ({
        root: row.root,
        ask: {
          id: row.ask_id,
          kind: row.kind,
          reason: row.reason,
          addressee: { actor: row.addressee, person },
          asker: {
            actor: row.asker,
            ...(row.asker_person === undefined
              ? {}
              : { person: row.asker_person }),
          },
          event,
          title: body.title,
          place: placeOf(row.source_kind, row.subject, body.data),
          ...(body.url === undefined ? {} : { openUrl: body.url }),
        },
      })
    )
  );

export const viewerAsks = (
  db: LedgerReader,
  scope: WorkScope,
  person: PersonId,
  filter: AskFilter
) => {
  const { orgId, asOfSeq } = scope;
  return select(
    db,
    AskRow,
    sql`select ${eventColumns(orgId, asOfSeq)}, a.id as ask_id, a.root, a.addressee, a.asker,
        ${askerPerson(asOfSeq)} as asker_person, a.kind, a.reason, s.kind as source_kind
      from ledger.asks a
      join ledger.events e on e.org_id = a.org_id and e.id = a.last_event_id
      join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
      where a.org_id = ${orgId} and ${liveAt("a", asOfSeq)}
        and a.addressee in (${personActors(orgId, person, asOfSeq)})
        and ${visible(orgId, asOfSeq)}
        and ${narrowed(filter)}`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(rows, (row) => openAsk(row, person), {
        concurrency: "unbounded",
      })
    ),
    Effect.map((opened) => opened.flatMap(Option.toArray))
  );
};
