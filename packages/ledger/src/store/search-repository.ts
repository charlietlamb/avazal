import type { SearchQuery as SearchTerms } from "@avazal/search/search/query";
import { and, type SQL, sql } from "drizzle-orm";
import { DateTime, Effect, Option, Schema } from "effect";
import type { SearchQuery } from "../schema/events-search";
import type { Position } from "./cursor";
import {
  atMicros,
  EventRow,
  eventColumns,
  microsOf,
  newestFirst,
  olderThan,
} from "./event-columns";
import type { LedgerDb } from "./ledger-db";
import { feedOnly, logFilters } from "./log-filters";
import { boxedCall, rowsOf, select, selectOne } from "./store-call";
import { type Audience, visible } from "./visible";

export const HEAD_ROWS = 2000;

export interface Scope extends Audience {
  readonly asOfSeq: number;
  readonly matches: SQL;
  readonly orgId: string;
  readonly query: SearchQuery;
  readonly terms: SearchTerms;
}

const Bounds = {
  scanned: Schema.Number,
  boundary_micros: Schema.NumberFromString,
  boundary_id: Schema.String,
};

const HeadRow = Schema.Union(
  Schema.Struct({ ...EventRow.fields, ...Bounds }),
  Schema.Struct({ ...Bounds, id: Schema.Null })
);

const feedFilter = ({ query }: Scope) =>
  query.type === undefined && query.typePrefix === undefined
    ? feedOnly
    : sql`true`;

const filters = ({ query, orgId, asOfSeq }: Scope) =>
  and(
    sql`true`,
    query.type === undefined ? undefined : sql`e.type = ${query.type}`,
    query.typePrefix === undefined
      ? undefined
      : sql`e.type like ${`${query.typePrefix.replaceAll("_", "\\_")}%`}`,
    query.subject === undefined ? undefined : sql`e.subject = ${query.subject}`,
    query.actor === undefined ? undefined : sql`e.actor = ${query.actor}`,
    query.source === undefined ? undefined : sql`e.source_id = ${query.source}`,
    logFilters(query, orgId, asOfSeq)
  ) ?? sql`true`;

const window = ({ query }: Scope) =>
  and(
    query.from === undefined
      ? undefined
      : sql`e.occurred_at >= ${DateTime.formatIso(query.from)}::timestamptz`,
    query.to === undefined
      ? undefined
      : sql`e.occurred_at < ${DateTime.formatIso(query.to)}::timestamptz`
  ) ?? sql`true`;

const below = (position: Position | undefined) =>
  position === undefined ? sql`true` : olderThan(position);

const since = (micros: number | undefined) =>
  micros === undefined ? sql`true` : sql`e.occurred_at >= ${atMicros(micros)}`;

const kept = (scope: Scope) =>
  sql`${scope.matches} and ${filters(scope)} and ${feedFilter(scope)} and ${visible(scope, scope.asOfSeq)}`;

export const headScan = (
  db: LedgerDb,
  scope: Scope,
  from: Position | undefined,
  limit: number
) =>
  select(
    db,
    HeadRow,
    sql`
    with head as (
      select * from ledger.events e
      where e.org_id = ${scope.orgId} and ${below(from)} and ${window(scope)}
        and ${feedFilter(scope)}
      order by ${newestFirst} limit ${HEAD_ROWS}
    ), bounds as (
      select ${microsOf(sql`e.occurred_at`)} as boundary_micros, e.id as boundary_id, (select count(*) from head)::int as scanned
      from head e order by e.occurred_at, e.id limit 1
    )
    select b.*, m.* from bounds b left join lateral (
      select ${eventColumns(scope, scope.asOfSeq)} from head e
      where ${kept(scope)} order by ${newestFirst} limit ${limit}
    ) m on true`
  ).pipe(
    Effect.map((rows) => {
      const [first] = rows;
      return {
        rows: rows.filter(
          (row): row is EventRow & typeof row => row.id !== null
        ),
        scanned: first?.scanned ?? 0,
        boundary:
          first &&
          ({
            micros: first.boundary_micros,
            id: first.boundary_id,
          } as Position),
      };
    })
  );

export const exactTail = (
  db: LedgerDb,
  scope: Scope,
  from: Position | undefined,
  sinceMicros: number | undefined,
  limit: number,
  boxMs: number
) =>
  boxedCall(() =>
    db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('statement_timeout', ${String(boxMs)}, true)`
      );
      const { rows } = await tx.execute(
        exactTailQuery(scope, from, sinceMicros, limit)
      );
      return rowsOf(EventRow)(rows);
    })
  );

export const exactTailQuery = (
  scope: Scope,
  from: Position | undefined,
  sinceMicros: number | undefined,
  limit: number
) => sql`
  select ${eventColumns(scope, scope.asOfSeq)} from ledger.events e
  where e.org_id = ${scope.orgId} and ${below(from)}
    and ${since(sinceMicros)} and ${window(scope)}
    and ${kept(scope)}
  order by ${newestFirst} limit ${limit}`;

export const hasOlder = (db: LedgerDb, scope: Scope, beforeMicros: number) =>
  selectOne(
    db,
    Schema.Struct({ found: Schema.Boolean }),
    sql`select exists (select 1 from ledger.events e where e.org_id = ${scope.orgId} and e.occurred_at < ${atMicros(beforeMicros)} and ${window(scope)}) as found`
  ).pipe(Effect.map((row) => Option.isSome(row) && row.value.found));
