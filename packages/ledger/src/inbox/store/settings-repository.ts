import { sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { inboxSettings } from "../../db/tables/inbox-settings";
import type { PersonId } from "../../schema/ids";
import { StoredInboxSettings } from "../../schema/inbox-settings";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { selectOne, storeCall } from "../../store/store-call";
import { DEFAULT_TUNING } from "../sensitivity";

export const DEFAULT_SETTINGS: StoredInboxSettings = {
  ...DEFAULT_TUNING,
  note: "",
  slackDms: true,
};

export const readSettings = (
  db: LedgerReader,
  orgId: string,
  person: PersonId
) =>
  Effect.map(
    selectOne(
      db,
      StoredInboxSettings,
      sql`select sensitivity, note, picks, slack_dms_off_at is null as "slackDms"
        from ledger.inbox_settings
        where org_id = ${orgId} and person_id = ${person}`
    ),
    Option.getOrElse(() => DEFAULT_SETTINGS)
  );

export const writeSettings = (
  db: LedgerDb,
  orgId: string,
  person: PersonId,
  { slackDms, ...tuning }: StoredInboxSettings,
  updatedAt: Date
) =>
  storeCall(() =>
    db
      .insert(inboxSettings)
      .values({
        orgId,
        personId: person,
        ...tuning,
        slackDmsOffAt: slackDms ? null : updatedAt,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [inboxSettings.orgId, inboxSettings.personId],
        set: {
          ...tuning,
          slackDmsAt: slackDms
            ? sql`case when ${inboxSettings.slackDmsOffAt} is not null then excluded.updated_at else ${inboxSettings.slackDmsAt} end`
            : null,
          slackDmsOffAt: slackDms
            ? null
            : sql`coalesce(${inboxSettings.slackDmsOffAt}, excluded.slack_dms_off_at)`,
          updatedAt,
        },
      })
  );
