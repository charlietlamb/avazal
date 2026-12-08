import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { PersonId } from "../../schema/ids";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { selectOne, storeCall } from "../../store/store-call";

const Push = Schema.Struct({
  person_id: Schema.String,
  refs: Schema.Array(Schema.String),
});

export const pushAt = (
  db: LedgerReader,
  orgId: string,
  channel: string,
  ts: string
) =>
  selectOne(
    db,
    Push,
    sql`select person_id, refs from ledger.bot_messages
      where org_id = ${orgId} and channel = ${channel} and ts = ${ts}
        and reason like 'inbox.%' and person_id is not null
      limit 1`
  );

export const setMuted = (
  db: LedgerDb,
  orgId: string,
  person: PersonId,
  asks: readonly string[],
  muted: boolean,
  at: Date
) =>
  storeCall(() =>
    db.execute(
      muted
        ? sql`insert into ledger.inbox_mutes (org_id, person_id, root, muted_at)
            select distinct a.org_id, ${person}, a.root, ${at.toISOString()}::timestamptz
            from ledger.asks a where a.org_id = ${orgId} and a.id = any(${textArray(asks)})
            on conflict do nothing`
        : sql`delete from ledger.inbox_mutes m using ledger.asks a
            where m.org_id = ${orgId} and m.person_id = ${person}
              and a.org_id = m.org_id and a.root = m.root and a.id = any(${textArray(asks)})`
    )
  );

export const setQuiet = (
  db: LedgerDb,
  orgId: string,
  person: PersonId,
  until: Date | null
) =>
  storeCall(() =>
    db.execute(sql`update ledger.inbox_settings
      set quiet_until = ${until === null ? null : until.toISOString()}::timestamptz
      where org_id = ${orgId} and person_id = ${person}`)
  );
