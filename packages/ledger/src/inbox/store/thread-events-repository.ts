import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { THREAD_TYPES } from "../../asks/cues/ask-cues";
import { RESOLVE_CUES } from "../../asks/cues/resolve-cues";
import { bareEventColumns, EventRow } from "../../store/event-columns";
import { openRows } from "../../store/event-reader";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, probe } from "../../store/visible";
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

const RootedRow = Schema.Struct({
  root: Schema.String,
  withdrawal_only: Schema.Boolean,
  ...EventRow.fields,
});

export interface After {
  readonly afterEvent: string;
  readonly root: string;
  readonly withdrawals?: readonly string[];
}

export const wholeThread = (root: string): After => ({ root, afterEvent: "" });

export const threadEvents = (
  db: LedgerReader,
  scope: WorkScope,
  threads: readonly After[]
) => {
  const withdrawals = threads.flatMap(({ afterEvent, withdrawals }) =>
    (withdrawals ?? []).map((id) => ({ id, afterEvent }))
  );
  return select(
    db,
    RootedRow,
    sql`select t.root, m.withdrawal_only, ${bareEventColumns(scope.asOfSeq)}
      from unnest(${textArray(threads.map(({ root }) => root))}, ${textArray(threads.map(({ afterEvent }) => afterEvent))}) as t(root, after_event)
      left join ledger.events a on a.org_id = ${scope.orgId} and a.id = t.after_event
      join lateral (
        select s.id, false as withdrawal_only from ledger.events s where s.org_id = ${scope.orgId} and s.subject = t.root
        union
        select g.from_ref, false from ledger.edges g
        where g.org_id = ${scope.orgId} and g.rel = 'replies_to' and g.to_ref = t.root
          and ${liveAt("g", scope.asOfSeq)} and ${effectiveEdge("g", scope.asOfSeq)}
        ${
          withdrawals.length === 0
            ? sql``
            : sql`
          union
          select f.id, true
          from unnest(${textArray(withdrawals.map(({ id }) => id))}, ${textArray(withdrawals.map(({ afterEvent }) => afterEvent))}) as w(id, after_event)
          join ledger.events f on f.org_id = a.org_id and f.id = w.id
          where w.after_event = t.after_event and a.subject = t.root
            and a.type = 'slack.message.posted' and f.type = 'slack.message.posted'
            and f.subject <> t.root and f.key_scope = a.key_scope
            and f.actor = a.actor and f.occurred_at > a.occurred_at
            and not exists (
              select 1 from ledger.edges r where r.org_id = f.org_id and r.from_ref = f.id
                and r.rel = 'replies_to' and ${liveAt("r", scope.asOfSeq)}
            )`
        }
      ) m on true
      join ledger.events e on e.org_id = ${scope.orgId} and e.id = m.id
        and (a.id is null or (e.occurred_at, e.seq) > (a.occurred_at, a.seq))
      where e.type = any(${textArray(TYPES)}) and ${probe.visible(scope, scope.asOfSeq)}
      order by e.occurred_at, e.seq`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.map(openRows(rows, "concise"), (opened) => {
        const byRoot = new Map<string, ThreadEvent[]>();
        opened.forEach((maybe, index) => {
          const root = rows[index]?.root;
          if (Option.isSome(maybe) && root !== undefined) {
            const { event, body } = maybe.value;
            const thread = byRoot.get(root) ?? [];
            thread.push({
              event,
              data: body.data ?? {},
              ...(rows[index]?.withdrawal_only ? { withdrawalOnly: true } : {}),
            });
            byRoot.set(root, thread);
          }
        });
        return byRoot;
      })
    )
  );
};
