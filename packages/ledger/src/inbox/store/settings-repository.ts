import { sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { inboxSettings } from "../../db/tables/inbox-settings";
import type { PersonId } from "../../schema/ids";
import { InboxSettings } from "../../schema/inbox-settings";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { selectOne, storeCall } from "../../store/store-call";
import { DEFAULT_TUNING } from "../sensitivity";

export const DEFAULT_SETTINGS: InboxSettings = { ...DEFAULT_TUNING, note: "" };

export const readSettings = (
  db: LedgerReader,
  orgId: string,
  person: PersonId
) =>
  Effect.map(
    selectOne(
      db,
      InboxSettings,
      sql`select sensitivity, note, picks from ledger.inbox_settings
        where org_id = ${orgId} and person_id = ${person}`
    ),
    Option.getOrElse(() => DEFAULT_SETTINGS)
  );

export const writeSettings = (
  db: LedgerDb,
  orgId: string,
  person: PersonId,
  settings: InboxSettings,
  updatedAt: Date
) =>
  storeCall(() =>
    db
      .insert(inboxSettings)
      .values({ orgId, personId: person, ...settings, updatedAt })
      .onConflictDoUpdate({
        target: [inboxSettings.orgId, inboxSettings.personId],
        set: { ...settings, updatedAt },
      })
  );
