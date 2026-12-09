import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { THREAD_TYPES } from "../../asks/cues/ask-cues";
import { RESOLVE_CUES, workResolveTypes } from "../../asks/cues/resolve-cues";
import {
  bareEventColumns,
  EventRow,
  Nullable,
} from "../../store/event-columns";
import { openRows } from "../../store/event-reader";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import {
  effectiveEdge,
  liveAt,
  nativeReply,
  probe,
  SLACK_CHANNEL_REPLY,
} from "../../store/visible";
import type { WorkScope } from "../../store/work-repository";
import type { ThreadEvent } from "../facts-of";

export const REOPENED = "avazal.work.reopened";
export const chainSubject = (chain: string) => `work:${chain}`;

const TYPES = [
  ...new Set([
    ...RESOLVE_CUES.flatMap((cue) => cue.types),
    ...THREAD_TYPES,
    ...workResolveTypes,
    REOPENED,
  ]),
];

const RootedRow = Schema.Struct({
  thread_key: Schema.String,
  before_latest_ask: Schema.Boolean,
  judged_reply: Schema.Boolean,
  source_kind: Nullable(Schema.String),
  withdrawal_only: Schema.Boolean,
  ...EventRow.fields,
});

export interface After {
  readonly afterEvent: string;
  readonly firstEvent?: string;
  readonly key?: string;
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
    sql`select t.thread_key, m.withdrawal_only, m.judged_reply,
        coalesce((e.occurred_at, e.seq) <= (a.occurred_at, a.seq), false) as before_latest_ask,
        s.kind as source_kind, ${bareEventColumns(scope.asOfSeq)}
      from unnest(
        ${textArray(threads.map(({ root }) => root))},
        ${textArray(threads.map(({ afterEvent }) => afterEvent))},
        ${textArray(threads.map(({ firstEvent }) => firstEvent ?? ""))},
        ${textArray(threads.map(({ key, root }) => key ?? root))}
      ) as t(root, after_event, first_event, thread_key)
      left join ledger.events a on a.org_id = ${scope.orgId} and a.id = t.after_event
      left join ledger.events first on first.org_id = a.org_id and first.id = t.first_event
      join lateral (
        select id, withdrawal_only, bool_and(judged_reply) as judged_reply
        from (
          select s.id, false as withdrawal_only, false as judged_reply from ledger.events s where s.org_id = ${scope.orgId} and s.subject = t.root
          union all
          select g.from_ref, false, g.basis = ${SLACK_CHANNEL_REPLY} from ledger.edges g
          where g.org_id = ${scope.orgId} and g.rel = 'replies_to'
            and ((g.to_ref = t.root and ${nativeReply("g")})
              or (g.to_ref = t.after_event and g.basis = ${SLACK_CHANNEL_REPLY}))
            and ${liveAt("g", scope.asOfSeq)} and ${effectiveEdge("g", scope.asOfSeq)}
          ${
            withdrawals.length === 0
              ? sql``
              : sql`
            union all
            select f.id, true, false
            from unnest(${textArray(withdrawals.map(({ id }) => id))}, ${textArray(withdrawals.map(({ afterEvent }) => afterEvent))}) as w(id, after_event)
            join ledger.events f on f.org_id = a.org_id and f.id = w.id
            where w.after_event = t.after_event and a.subject = t.root
              and a.type = 'slack.message.posted' and f.type = 'slack.message.posted'
              and f.subject <> t.root and f.key_scope = a.key_scope
              and f.actor = a.actor and f.occurred_at > a.occurred_at
              and not exists (
                select 1 from ledger.edges r where r.org_id = f.org_id and r.from_ref = f.id
                  and r.rel = 'replies_to' and ${nativeReply("r")} and ${liveAt("r", scope.asOfSeq)}
              )`
          }
        ) replies
        group by id, withdrawal_only
      ) m on true
      join ledger.events e on e.org_id = ${scope.orgId} and e.id = m.id
        and (a.id is null or (e.occurred_at, e.seq) > (a.occurred_at, a.seq)
          or (first.id is not null and not m.withdrawal_only and e.type = 'slack.message.posted'
            and (e.occurred_at, e.seq) > (first.occurred_at, first.seq)))
      left join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
      where e.type = any(${textArray(TYPES)}) and ${probe.visible(scope, scope.asOfSeq)}
      order by e.occurred_at, e.seq`
  ).pipe(
    Effect.flatMap((rows) =>
      Effect.map(openRows(rows, "concise"), (opened) => {
        const byThread = new Map<string, ThreadEvent[]>();
        opened.forEach((maybe, index) => {
          const row = rows[index];
          if (row === undefined || Option.isNone(maybe)) {
            return;
          }
          const { event, body } = maybe.value;
          const thread = byThread.get(row.thread_key) ?? [];
          thread.push({
            event,
            data: body.data ?? {},
            sourceKind: row.source_kind,
            ...(row.before_latest_ask ? { customerOnly: true } : {}),
            ...(row.judged_reply ? { judgedReply: true } : {}),
            ...(row.withdrawal_only ? { withdrawalOnly: true } : {}),
          });
          byThread.set(row.thread_key, thread);
        });
        return byThread;
      })
    )
  );
};
