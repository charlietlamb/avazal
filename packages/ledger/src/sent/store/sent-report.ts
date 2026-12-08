import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerReader } from "../../store/ledger-db";
import { select } from "../../store/store-call";

const SendRow = Schema.Struct({
  person_id: Schema.String,
  reason: Schema.String,
  messages: Schema.Number,
  linked: Schema.Number,
  chars: Schema.Number,
});

const HoldRow = Schema.Struct({
  person_id: Schema.String,
  reason: Schema.String,
  items: Schema.Number,
});

const MuteRow = Schema.Struct({
  person_id: Schema.String,
  threads: Schema.Number,
});

export const SentReport = Schema.Struct({
  sends: Schema.Array(SendRow),
  holds: Schema.Array(HoldRow),
  mutes: Schema.Array(MuteRow),
});
export type SentReport = typeof SentReport.Type;

export const CHANNEL = "(channel)";

export const sentReport = (db: LedgerReader, orgId: string, since: Date) => {
  const from = since.toISOString();
  return Effect.all(
    {
      sends: select(
        db,
        SendRow,
        sql`select coalesce(person_id, ${CHANNEL}) as person_id, reason,
            count(*)::int as messages,
            (count(*) filter (where cardinality(links) > 0))::int as linked,
            round(avg(chars))::int as chars
          from ledger.bot_messages
          where org_id = ${orgId} and sent_at >= ${from}::timestamptz
          group by 1, 2 order by 1, 2`
      ),
      holds: select(
        db,
        HoldRow,
        sql`select person_id, case when outcome = 'held' then reason else outcome end as reason,
            count(*)::int as items
          from ledger.inbox_dms
          where org_id = ${orgId} and outcome in ('held', 'not_sent', 'unknown')
            and coalesce(settled_at, created_at) >= ${from}::timestamptz
          group by 1, 2 order by 1, 2`
      ),
      mutes: select(
        db,
        MuteRow,
        sql`select m.person_id, count(*)::int as threads
          from ledger.inbox_mutes m
          where m.org_id = ${orgId} and m.muted_at >= ${from}::timestamptz
            and exists (select 1 from ledger.inbox_dms d
              join ledger.asks a on a.org_id = d.org_id and a.id = d.ask_id
              where d.org_id = m.org_id and d.person_id = m.person_id and a.root = m.root
                and d.outcome = 'sent' and d.settled_at <= m.muted_at)
          group by 1 order by 1`
      ),
    },
    { concurrency: "unbounded" }
  ).pipe(Effect.withSpan("SentReport.read", { attributes: { orgId } }));
};
