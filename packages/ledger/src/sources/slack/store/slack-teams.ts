import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { select } from "../../../store/store-call";

const SlackTeam = Schema.Struct({
  id: Schema.String,
  team_id: Schema.NullOr(Schema.String),
  people: Schema.Number,
  connected: Schema.Boolean,
  organization: Schema.Boolean,
});

const live = sql`k.org_id = s.org_id and k.source_id = s.id and k.token is not null`;

export const slackTeams = (db: LedgerDb, orgId: string, person: string) =>
  select(
    db,
    SlackTeam,
    sql`select s.id, i.team_id,
        (select count(distinct k.person_id)::int from ledger.slack_connections k
          where ${live} and not k.bot) as people,
        exists (select 1 from ledger.slack_connections k
          where ${live} and not k.bot and k.person_id = ${person}) as connected,
        exists (select 1 from ledger.slack_connections k
          where ${live} and k.bot) as organization
      from ledger.sources s
      left join ledger.slack_installs i on i.org_id = s.org_id and i.source_id = s.id
      where s.org_id = ${orgId} and s.kind = 'slack'`
  );
