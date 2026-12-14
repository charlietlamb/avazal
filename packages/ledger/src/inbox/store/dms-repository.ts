import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { AskId, PersonId } from "../../schema/ids";
import { Nullable } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { int8Array, textArray } from "../../store/pg-array";
import { select, storeCall } from "../../store/store-call";
import type { Settlement } from "../../triggers/delivery";
import {
  type HoldReason,
  PASSING_HOLDS,
  type PushHistory,
  RETRY_AFTER,
} from "../push/push-plan";

const HELD = "held";

const reclaimable = (row: string, now: Date) =>
  sql`((${sql.raw(row)}.outcome = ${HELD} and ${sql.raw(row)}.reason = any(${textArray(PASSING_HOLDS)}))
    or ${sql.raw(row)}.retry_at <= ${now.toISOString()}::timestamptz)`;

const Millis = Schema.NumberFromString;

const Subscriber = Schema.Struct({
  org_id: Schema.String,
  person_id: PersonId,
  since: Millis,
  quiet_until: Nullable(Millis),
});
export type Subscriber = typeof Subscriber.Type;

const epoch = (column: string) =>
  sql.raw(`(extract(epoch from ${column}) * 1000)::int8::text`);

export const subscribers = (db: LedgerReader) =>
  select(
    db,
    Subscriber,
    sql`select org_id, person_id, ${epoch("slack_dms_at")} as since,
        ${epoch("quiet_until")} as quiet_until
      from ledger.inbox_settings where slack_dms_at is not null
      union all
      select k.org_id, k.person_id, ${epoch("min(k.dms_from)")} as since,
        ${epoch("s.quiet_until")} as quiet_until
      from ledger.slack_connections k
      join ledger.slack_installs i on i.org_id = k.org_id and i.source_id = k.source_id and i.disabled_at is null
      join ledger.slack_connections b on b.org_id = k.org_id and b.source_id = k.source_id and b.bot and b.token is not null
      left join ledger.inbox_settings s on s.org_id = k.org_id and s.person_id = k.person_id
      where not k.bot and k.token is not null
        and s.slack_dms_at is null and s.slack_dms_off_at is null
      group by k.org_id, k.person_id, s.quiet_until`
  );

const HistoryRow = Schema.Struct({
  ask_id: AskId,
  claimed: Schema.Boolean,
  muted: Schema.Boolean,
  settling: Schema.Boolean,
});

export const pushHistory = (
  db: LedgerReader,
  { org_id, person_id }: Subscriber,
  asks: readonly AskId[],
  now: Date
): Effect.Effect<
  PushHistory,
  Effect.Effect.Error<ReturnType<typeof select>>
> =>
  asks.length === 0
    ? Effect.succeed({
        claimed: new Set(),
        muted: new Set(),
        settling: new Set(),
      })
    : Effect.map(
        select(
          db,
          HistoryRow,
          sql`with judging as materialized (
              select distinct subject_ask_id, subject_event_id from ledger.ask_jobs
              where org_id = ${org_id} and subject_ask_id = any(${textArray(asks)})
                and state in ('pending', 'leased') and 'answers' = any(questions)
            )
            select a.id as ask_id,
              exists (select 1 from ledger.inbox_dms d
                where d.org_id = a.org_id and d.person_id = ${person_id} and d.ask_id = a.id
                  and not ${reclaimable("d", now)}) as claimed,
              j.subject_ask_id is not null as settling,
              exists (select 1 from ledger.inbox_mutes m
                where m.org_id = a.org_id and m.person_id = ${person_id} and m.root = a.root) as muted
            from ledger.asks a
            left join judging j on j.subject_ask_id = a.id and j.subject_event_id = a.last_event_id
            where a.org_id = ${org_id} and a.until_seq is null and a.id = any(${textArray(asks)})`
        ),
        (rows) => ({
          claimed: new Set(rows.filter((row) => row.claimed).map(idOf)),
          muted: new Set(rows.filter((row) => row.muted).map(idOf)),
          settling: new Set(rows.filter((row) => row.settling).map(idOf)),
        })
      );

const idOf = ({ ask_id }: { readonly ask_id: AskId }) => ask_id;

const Claimed = Schema.Struct({ ask_id: AskId });

export const claimDms = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  asks: readonly AskId[],
  now: Date
) =>
  asks.length === 0
    ? Effect.succeed([])
    : Effect.map(
        select(
          db,
          Claimed,
          sql`insert into ledger.inbox_dms (org_id, person_id, ask_id, created_at)
            select ${org_id}, ${person_id}, unnest(${textArray(asks)}), ${now.toISOString()}::timestamptz
            on conflict (org_id, person_id, ask_id) do update
              set created_at = excluded.created_at,
                attempts = inbox_dms.attempts + (inbox_dms.outcome = 'not_sent')::int,
                outcome = null, reason = null, settled_at = null, retry_at = null
                where ${reclaimable("inbox_dms", now)}
            returning ask_id`
        ),
        (rows) => rows.map(idOf)
      );

export const settleDms = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  asks: readonly AskId[],
  { outcome, reason, retryable = false }: Settlement,
  settledAt: Date
) =>
  storeCall(() =>
    db.execute(sql`update ledger.inbox_dms
      set outcome = ${outcome}, reason = ${reason ?? null}, settled_at = ${settledAt.toISOString()}::timestamptz,
        retry_at = case when ${retryable}::boolean
          then ${settledAt.toISOString()}::timestamptz + (${int8Array(RETRY_AFTER)})[attempts] * interval '1 millisecond' end
      where org_id = ${org_id} and person_id = ${person_id} and ask_id = any(${textArray(asks)})`)
  );

export interface Hold {
  readonly ask: AskId;
  readonly reason: HoldReason;
}

export const recordHolds = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  holds: readonly Hold[],
  at: Date
) =>
  holds.length === 0
    ? Effect.void
    : storeCall(() =>
        db.execute(sql`insert into ledger.inbox_dms
            (org_id, person_id, ask_id, outcome, reason, created_at, settled_at)
          select ${org_id}, ${person_id}, hold.ask, ${HELD}, hold.reason,
            ${at.toISOString()}::timestamptz, ${at.toISOString()}::timestamptz
          from unnest(${textArray(holds.map(({ ask }) => ask))},
            ${textArray(holds.map(({ reason }) => reason))}) as hold(ask, reason)
          on conflict (org_id, person_id, ask_id) do update
            set reason = excluded.reason, settled_at = excluded.settled_at
            where inbox_dms.outcome = ${HELD} and inbox_dms.reason is distinct from excluded.reason`)
      );
