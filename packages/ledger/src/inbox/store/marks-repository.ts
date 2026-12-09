import type { MarkKind } from "@avazal/asks/mark";
import { type SQL, sql } from "drizzle-orm";
import { DateTime, Effect, Schema } from "effect";
import type { AskId, PersonId } from "../../schema/ids";
import type { LedgerEvent } from "../../schema/ledger-event";
import { Instant, Nullable } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { personActors } from "../../store/person-actors";
import { textArray } from "../../store/pg-array";
import { select, storeCall } from "../../store/store-call";
import type { WorkScope } from "../../store/work-repository";
import type { InboxMark } from "../facts";

const Count = Nullable(Schema.NumberFromString);

const MarkRow = Schema.Struct({
  ask_id: Schema.String,
  dismissed: Nullable(Schema.Literal("not_mine", "not_ask")),
  done_seq: Count,
  kept_seq: Count,
  kept_at: Nullable(Instant),
  seen_seq: Count,
  snoozed_until: Count,
});

const Written = Schema.Struct({ ask_id: Schema.String });

export interface Marker {
  readonly now: Date;
  readonly person: PersonId;
  readonly scope: WorkScope;
}

const markOf = ({ ask_id: _, ...row }: typeof MarkRow.Type): InboxMark => ({
  ...(row.dismissed ? { dismissed: row.dismissed } : {}),
  ...(row.done_seq === undefined ? {} : { doneSeq: row.done_seq }),
  ...(row.kept_at === undefined
    ? {}
    : { keptAt: DateTime.unsafeMake(row.kept_at) }),
  ...(row.kept_seq === undefined ? {} : { keptSeq: row.kept_seq }),
  ...(row.seen_seq === undefined ? {} : { seenSeq: row.seen_seq }),
  ...(row.snoozed_until === undefined
    ? {}
    : { snoozedUntil: row.snoozed_until }),
});

export const readMarks = (
  db: LedgerDb,
  { scope, person }: Omit<Marker, "now">,
  asks: readonly AskId[]
) =>
  Effect.map(
    select(
      db,
      MarkRow,
      sql`select m.ask_id, m.dismissed, m.done_seq::text, m.kept_seq::text, m.seen_seq::text,
          case when m.kept_seq <= ${scope.asOfSeq} then m.kept_event_at end as kept_at,
          (extract(epoch from m.snoozed_until) * 1000)::int8::text as snoozed_until
        from ledger.inbox_marks m
        where m.org_id = ${scope.orgId} and m.person_id = ${person} and m.ask_id = any(${textArray(asks)})`
    ),
    (rows) => new Map(rows.map((row) => [row.ask_id, markOf(row)]))
  );

const upsert = (
  db: LedgerDb,
  { scope, person, now }: Marker,
  asks: readonly AskId[],
  set: {
    readonly columns: SQL;
    readonly values: SQL;
    readonly update: SQL;
    readonly where?: SQL;
  }
) =>
  Effect.map(
    select(
      db,
      Written,
      sql`insert into ledger.inbox_marks (org_id, person_id, ask_id, ${set.columns}, updated_at)
        select a.org_id, ${person}, a.id, ${set.values}, ${now.toISOString()}::timestamptz
        from ledger.asks a
        where a.org_id = ${scope.orgId} and a.id = any(${textArray(asks)}) and a.until_seq is null
          and a.addressee in (${personActors(scope.orgId, person, scope.asOfSeq)})
        on conflict (org_id, person_id, ask_id) do update set ${set.update}, updated_at = excluded.updated_at
        ${set.where ?? sql``}
        returning ask_id`
    ),
    (rows) => rows.length
  );

const MARK_COLUMNS = sql`done_seq, snoozed_until, dismissed`;
const MARK_UPDATE = sql`done_seq = excluded.done_seq, snoozed_until = excluded.snoozed_until, dismissed = excluded.dismissed`;

const markValues = (
  kind: MarkKind | undefined,
  doneSeq: number,
  until?: Date
): SQL => {
  const done = kind === "done" ? doneSeq : null;
  const snoozed = kind === "snoozed" && until ? until.toISOString() : null;
  const dismissed = kind === "not_mine" || kind === "not_ask" ? kind : null;
  return sql`${done}::int8, ${snoozed}::timestamptz, ${dismissed}::text`;
};

export const writeMark = (
  db: LedgerDb,
  marker: Marker,
  ask: AskId,
  mark: { readonly kind?: MarkKind; readonly until?: Date }
) =>
  upsert(db, marker, [ask], {
    columns: MARK_COLUMNS,
    values: markValues(mark.kind, marker.scope.asOfSeq, mark.until),
    update: MARK_UPDATE,
  });

export const writeKeep = (
  db: LedgerDb,
  marker: Marker,
  ask: AskId,
  event: Pick<LedgerEvent, "seq" | "occurredAt">,
  askSeq: number
) =>
  upsert(db, marker, [ask], {
    columns: sql`kept_seq, kept_event_at`,
    values: sql`${event.seq}::int8, ${DateTime.formatIso(event.occurredAt)}::timestamptz`,
    update: sql`kept_seq = excluded.kept_seq, kept_event_at = excluded.kept_event_at`,
    where: sql`where ledger.inbox_marks.dismissed is null
      and (ledger.inbox_marks.snoozed_until is null or ledger.inbox_marks.snoozed_until <= excluded.updated_at)
      and (ledger.inbox_marks.done_seq is null or ledger.inbox_marks.done_seq < ${askSeq}::int8)
      and (ledger.inbox_marks.kept_seq is null
        or (ledger.inbox_marks.kept_event_at, ledger.inbox_marks.kept_seq)
          < (excluded.kept_event_at, excluded.kept_seq))`,
  });

export const pruneMarks = (db: LedgerReader, orgId: string) =>
  storeCall(() =>
    db.execute(sql`delete from ledger.inbox_marks m
      where m.org_id = ${orgId}
        and not exists (select 1 from ledger.asks a where a.org_id = m.org_id and a.id = m.ask_id)`)
  );

export const writeSeen = (
  db: LedgerDb,
  marker: Marker,
  asks: readonly AskId[]
) =>
  upsert(db, marker, asks, {
    columns: sql`seen_seq`,
    values: sql`${marker.scope.asOfSeq}::int8`,
    update: sql`seen_seq = greatest(ledger.inbox_marks.seen_seq, excluded.seen_seq)`,
  });
