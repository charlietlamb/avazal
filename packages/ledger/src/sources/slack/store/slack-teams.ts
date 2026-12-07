import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { select } from "../../../store/store-call";

const SlackTeam = Schema.Struct({
  id: Schema.String,
  team_id: Schema.NullOr(Schema.String),
});

export const slackTeams = (db: LedgerDb, orgId: string) =>
  select(
    db,
    SlackTeam,
    sql`select s.id, i.team_id from ledger.sources s
      left join ledger.slack_installs i on i.org_id = s.org_id and i.source_id = s.id
      where s.org_id = ${orgId} and s.kind = 'slack'`
  );
