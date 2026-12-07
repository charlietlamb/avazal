import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, selectOne } from "../../../store/store-call";

const TeamSource = Schema.Struct({
  teamId: Schema.String,
  sourceId: Schema.String,
});

const Install = Schema.Struct({
  installationId: Schema.String,
  account: Schema.String,
  accountType: Schema.String,
});

export const slackTeamSources = (db: LedgerDb, orgId: string) =>
  select(
    db,
    TeamSource,
    sql`select team_id as "teamId", source_id as "sourceId" from ledger.slack_installs
      where org_id = ${orgId} and disabled_at is null`
  ).pipe(
    Effect.map(
      (rows) => new Map(rows.map((row) => [row.teamId, row.sourceId]))
    ),
    Effect.orElseSucceed(() => new Map<string, string>())
  );

export const activeGithubInstall = (db: LedgerDb, orgId: string) =>
  selectOne(
    db,
    Install,
    sql`select installation_id as "installationId", account, account_type as "accountType" from ledger.github_installs
      where org_id = ${orgId} and state = 'active' order by installation_id limit 1`
  );
