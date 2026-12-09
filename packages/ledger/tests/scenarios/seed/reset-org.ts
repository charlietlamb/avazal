import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { execute } from "../../support/test-store";

const ACTIVITY = [
  "dedupe",
  "current_versions",
  "version_log",
  "version_backing",
  "edges",
  "link_log",
  "link_jobs",
  "asks",
  "ask_jobs",
  "ask_labels",
  "bot_messages",
  "inbox_dms",
  "inbox_marks",
  "inbox_mutes",
  "inbox_settings",
  "work_items",
  "work_members",
  "batches",
  "deliveries",
  "delivery_events",
  "events",
] as const;

export const resetOrg = (orgId: string) =>
  Effect.forEach(
    ACTIVITY,
    (table) =>
      execute(
        sql`delete from ${sql.identifier("ledger")}.${sql.identifier(table)} where org_id = ${orgId}`
      ),
    { discard: true }
  );
