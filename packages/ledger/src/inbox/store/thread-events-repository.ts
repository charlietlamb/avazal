import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { THREAD_TYPES } from "../../asks/cues/ask-cues";
import { RESOLVE_CUES } from "../../asks/cues/resolve-cues";
import { EventRow, eventColumns } from "../../store/event-columns";
import { openEvent } from "../../store/event-reader";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, visible } from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import type { ThreadEvent } from "../facts-of";

export const REOPENED = "avazal.work.reopened";
export const chainSubject = (chain: string) => `work:${chain}`;

const TYPES = [
  ...new Set([
    ...RESOLVE_CUES.flatMap((cue) => cue.types),
    ...THREAD_TYPES,
    REOPENED,
  ]),
];

const RootedRow = Schema.Struct({ root: Schema.String, ...EventRow.fields });

export interface After {
  readonly afterEvent: string;
  readonly root: string;
}

export const wholeThread = (root: string): After => ({ root, afterEvent: "" });

export const threadEvents = (
  db: LedgerReader,
  scope: WorkScope,
  threads: readonly After[]
) =>
  select(
    db,
    RootedRow,
    sql`select t.root, ${eventColumns(scope, scope.asOfSeq)}
      from unnest(${textArray(threads.map(({ root }) => root))}, ${textArray(threads.map(({ afterEvent }) => afterEvent))}) as t(root, after_event)
      left join ledger.events a on a.org_id = ${scope.orgId} and a.id = t.after_event
      join lateral (
        select s.id from ledger.events s where s.org_id = ${scope.orgId} and s.subject = t.root
        union
        select g.from_ref from ledger.edges g
        where g.org_id = ${scope.orgId} and g.rel = 'replies_to' and g.to_ref = t.root
          and ${liveAt("g", scope.asOfSeq)} and ${effectiveEdge("g", scope.asOfSeq)}
      ) m on true
      join ledger.events e on e.org_id = ${scope.orgId} and e.id = m.id
        and (a.id is null or (e.occurred_at, e.seq) > (a.occurred_at, a.seq))
      where e.type = any(${textArray(TYPES)}) and ${visible(scope, scope.asOfSeq)}
      order by e.occurred_at, e.seq`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.forEach(
        rows,
        (row) =>
          Effect.map(
            openEvent(row, "concise"),
            Option.map(({ event, body }) => ({
              root: row.root,
              event: { event, data: body.data ?? {} } as ThreadEvent,
            }))
          ),
        { concurrency: "unbounded" }
      )
    ),
    Effect.map((opened) => {
      const byRoot = new Map<string, ThreadEvent[]>();
      for (const { root, event } of opened.flatMap(Option.toArray)) {
        byRoot.set(root, [...(byRoot.get(root) ?? []), event]);
      }
      return byRoot;
    })
  );
