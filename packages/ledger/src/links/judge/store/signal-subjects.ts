import { type SQL, sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import type { LedgerReader } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select } from "../../../store/store-call";
import { visible, wholeOrg } from "../../../store/visible";
import type { LinkEvent } from "../../extract/link-event";
import type { Signal } from "../../model/rows";
import type { Linked } from "../shortlist";
import { judgedSubject, LATEST } from "./pool-events";

const HOUR = 3_600_000;
const HOPS = 500;
const CONTAINER = /^(slack:[^:]+):/u;

export interface SignalScope {
  readonly actors: readonly string[];
  readonly containers: readonly string[];
  readonly end: number;
  readonly ids: readonly string[];
  readonly start: number;
}

export const signalScope = (events: readonly LinkEvent[]): SignalScope => {
  const times = events.map((event) => event.occurredAt.epochMillis);
  return {
    ids: events.map(({ id }) => id),
    actors: [...new Set(events.flatMap(({ actor }) => (actor ? [actor] : [])))],
    containers: [
      ...new Set(
        events.flatMap(({ subject }) => CONTAINER.exec(subject)?.[1] ?? [])
      ),
    ],
    start: Math.min(...times),
    end: Math.max(...times),
  };
};

const Weighted = Schema.Struct({
  subject: Schema.String,
  weight: Schema.Number,
});

const between = (scope: SignalScope, signal: Signal) =>
  sql`e.occurred_at between ${new Date(scope.start - signal.hours * HOUR).toISOString()}::timestamptz
    and ${new Date(scope.end + signal.hours * HOUR).toISOString()}::timestamptz`;

const via = (signal: Signal) => textArray(signal.via ?? []);

const ranked = (signal: Signal, scored: SQL, ties: SQL = sql`subject`) =>
  sql`select subject, weight::float8 as weight from (${scored}) s
    where ${judgedSubject(sql`s.subject`)}
    order by weight desc, ${ties} limit ${signal.limit}`;

const touching = (orgId: string, signal: Signal, refs: SQL) => {
  const side = (column: string) =>
    sql`select x.from_ref, x.to_ref from ${refs} r
      join ledger.edges x on x.org_id = ${orgId} and x.${sql.raw(column)} = r.ref
      where x.until_seq is null and x.tier <> 'rejected' and x.rel = any(${via(signal)})`;
  return sql`(${side("from_ref")} limit ${HOPS}) union (${side("to_ref")} limit ${HOPS})`;
};

const conversation = (orgId: string, scope: SignalScope, signal: Signal) =>
  ranked(
    signal,
    sql`select x.to_ref as subject, max(coalesce(x.confidence, 1)) as weight
      from ledger.edges x
      where x.org_id = ${orgId} and x.from_ref = any(${textArray(scope.ids)})
        and x.until_seq is null and x.tier <> 'rejected'
        and not (x.rel = any(${via(signal)}))
      group by x.to_ref`
  );

const graph = (orgId: string, scope: SignalScope, signal: Signal) =>
  ranked(
    signal,
    sql`with recent as (
        select e.id as ref from ledger.events e
        where e.org_id = ${orgId} and ${between(scope, signal)} and ${visible(wholeOrg(orgId), LATEST)}
      ),
      first_hop as (${touching(orgId, signal, sql`recent`)}),
      reached as (
        select from_ref as ref from first_hop union select to_ref from first_hop
      ),
      second_hop as (${touching(orgId, signal, sql`reached`)}),
      ends as (
        select from_ref as ref from second_hop
        union all select to_ref from second_hop
      )
      select coalesce(e.subject, ends.ref) as subject, count(*) as weight from ends
      left join ledger.events e on e.org_id = ${orgId} and e.id = ends.ref
      group by 1`
  );

const history = (orgId: string, scope: SignalScope, signal: Signal) =>
  ranked(
    signal,
    sql`select x.to_ref as subject, count(*) as weight, max(e.occurred_at) as latest
      from ledger.events e
      join ledger.edges x on x.org_id = e.org_id and x.from_ref = e.id and x.until_seq is null
      where e.org_id = ${orgId} and ${between(scope, signal)}
        and x.rel = any(${via(signal)}) and x.tier <> 'rejected'
        and (e.actor = any(${textArray(scope.actors)})
          or substring(e.subject from '^(slack:[^:]+):') = any(${textArray(scope.containers)}))
        and not (e.id = any(${textArray(scope.ids)}))
        and ${visible(wholeOrg(orgId), LATEST)}
      group by x.to_ref`,
    sql`latest desc, subject`
  );

const QUERIES: Partial<
  Record<
    Signal["kind"],
    (orgId: string, scope: SignalScope, signal: Signal) => SQL
  >
> = { conversation, graph, history };

export const signalSubjects = (
  db: LedgerReader,
  orgId: string,
  signals: readonly Signal[],
  scope: SignalScope
): Effect.Effect<Linked, StoreUnavailable> =>
  Effect.map(
    Effect.forEach(
      signals.flatMap((signal) => {
        const query = QUERIES[signal.kind];
        return query ? [{ signal, query: query(orgId, scope, signal) }] : [];
      }),
      ({ signal, query }) =>
        Effect.map(
          select(db, Weighted, query),
          (rows) =>
            [
              signal.name,
              new Map(rows.map(({ subject, weight }) => [subject, weight])),
            ] as const
        ),
      { concurrency: 3 }
    ),
    (lists) => new Map(lists)
  );

export const subjectsOf = (linked: Linked) =>
  new Set([...linked.values()].flatMap((weights) => [...weights.keys()]));
