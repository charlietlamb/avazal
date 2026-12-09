import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { AskId, PersonId } from "../../schema/ids";
import { Nullable } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select, selectOne, storeCall } from "../../store/store-call";
import type { Settlement } from "../../triggers/delivery";
import {
  type HoldReason,
  type PushHistory,
  type PushMode,
  pushReason,
} from "../push/push-plan";
import { DEFAULT_TUNING } from "../sensitivity";

const HELD = "held";

const Millis = Schema.NumberFromString;

const Subscriber = Schema.Struct({
  org_id: Schema.String,
  person_id: PersonId,
  since: Millis,
  quiet_until: Nullable(Millis),
  digested_at: Nullable(Millis),
});
export type Subscriber = typeof Subscriber.Type;

const epoch = (column: string) =>
  sql.raw(`(extract(epoch from ${column}) * 1000)::int8::text`);

export const subscribers = (db: LedgerReader) =>
  select(
    db,
    Subscriber,
    sql`select org_id, person_id, ${epoch("slack_dms_at")} as since,
        ${epoch("quiet_until")} as quiet_until, ${epoch("digested_at")} as digested_at
      from ledger.inbox_settings where slack_dms_at is not null
      union all
      select k.org_id, k.person_id, ${epoch("min(k.dms_from)")} as since,
        ${epoch("s.quiet_until")} as quiet_until, ${epoch("s.digested_at")} as digested_at
      from ledger.slack_connections k
      join ledger.slack_installs i on i.org_id = k.org_id and i.source_id = k.source_id and i.disabled_at is null
      join ledger.slack_connections b on b.org_id = k.org_id and b.source_id = k.source_id and b.bot and b.token is not null
      left join ledger.inbox_settings s on s.org_id = k.org_id and s.person_id = k.person_id
      where not k.bot and k.token is not null
        and s.slack_dms_at is null and s.slack_dms_off_at is null
      group by k.org_id, k.person_id, s.quiet_until, s.digested_at`
  );

const HistoryRow = Schema.Struct({
  ask_id: AskId,
  claimed: Schema.Boolean,
  muted: Schema.Boolean,
});

export const pushHistory = (
  db: LedgerReader,
  { org_id, person_id }: Subscriber,
  asks: readonly AskId[]
): Effect.Effect<
  PushHistory,
  Effect.Effect.Error<ReturnType<typeof select>>
> =>
  asks.length === 0
    ? Effect.succeed({ claimed: new Set(), muted: new Set() })
    : Effect.map(
        select(
          db,
          HistoryRow,
          sql`select a.id as ask_id,
              exists (select 1 from ledger.inbox_dms d
                where d.org_id = a.org_id and d.person_id = ${person_id} and d.ask_id = a.id
                  and d.outcome is distinct from ${HELD}) as claimed,
              exists (select 1 from ledger.inbox_mutes m
                where m.org_id = a.org_id and m.person_id = ${person_id} and m.root = a.root) as muted
            from ledger.asks a
            where a.org_id = ${org_id} and a.id = any(${textArray(asks)})`
        ),
        (rows) => ({
          claimed: new Set(rows.filter((row) => row.claimed).map(idOf)),
          muted: new Set(rows.filter((row) => row.muted).map(idOf)),
        })
      );

const idOf = ({ ask_id }: { readonly ask_id: AskId }) => ask_id;

const Count = Schema.Struct({ count: Schema.NumberFromString });

export const realtimeSince = (
  db: LedgerReader,
  { org_id, person_id }: Subscriber,
  since: Date
) =>
  Effect.map(
    selectOne(
      db,
      Count,
      sql`select count(*)::text as count from ledger.bot_messages
        where org_id = ${org_id} and person_id = ${person_id}
          and reason = ${pushReason("realtime")} and sent_at > ${since.toISOString()}::timestamptz`
    ),
    (row) =>
      Option.match(row, { onNone: () => 0, onSome: ({ count }) => count })
  );

const Claimed = Schema.Struct({ ask_id: AskId });

export const claimDms = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  asks: readonly AskId[],
  mode: PushMode,
  now: Date
) =>
  asks.length === 0
    ? Effect.succeed([])
    : Effect.map(
        select(
          db,
          Claimed,
          sql`insert into ledger.inbox_dms (org_id, person_id, ask_id, mode, created_at)
            select ${org_id}, ${person_id}, unnest(${textArray(asks)}), ${mode}, ${now.toISOString()}::timestamptz
            on conflict (org_id, person_id, ask_id) do update
              set mode = excluded.mode, created_at = excluded.created_at,
                outcome = null, reason = null, settled_at = null
              where inbox_dms.outcome = ${HELD}
            returning ask_id`
        ),
        (rows) => rows.map(idOf)
      );

export const settleDms = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  asks: readonly AskId[],
  { outcome, reason }: Settlement,
  settledAt: Date
) =>
  storeCall(() =>
    db.execute(sql`update ledger.inbox_dms
      set outcome = ${outcome}, reason = ${reason ?? null}, settled_at = ${settledAt.toISOString()}::timestamptz
      where org_id = ${org_id} and person_id = ${person_id} and ask_id = any(${textArray(asks)})`)
  );

export interface Hold {
  readonly ask: AskId;
  readonly mode: PushMode;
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
            (org_id, person_id, ask_id, mode, outcome, reason, created_at, settled_at)
          select ${org_id}, ${person_id}, hold.ask, hold.mode, ${HELD}, hold.reason,
            ${at.toISOString()}::timestamptz, ${at.toISOString()}::timestamptz
          from unnest(${textArray(holds.map(({ ask }) => ask))}, ${textArray(holds.map(({ mode }) => mode))},
            ${textArray(holds.map(({ reason }) => reason))}) as hold(ask, mode, reason)
          on conflict (org_id, person_id, ask_id) do update
            set mode = excluded.mode, reason = excluded.reason, settled_at = excluded.settled_at
            where inbox_dms.outcome = ${HELD}
              and (inbox_dms.mode, inbox_dms.reason) is distinct from (excluded.mode, excluded.reason)`)
      );

export const markDigested = (
  db: LedgerDb,
  { org_id, person_id }: Subscriber,
  at: Date
) =>
  storeCall(() =>
    db.execute(sql`insert into ledger.inbox_settings
        (org_id, person_id, sensitivity, note, picks, digested_at, updated_at)
      values (${org_id}, ${person_id}, ${DEFAULT_TUNING.sensitivity}, '', '{}'::jsonb,
        ${at.toISOString()}::timestamptz, ${at.toISOString()}::timestamptz)
      on conflict (org_id, person_id) do update set digested_at = excluded.digested_at`)
  );
