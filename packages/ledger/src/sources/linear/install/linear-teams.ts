import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { OrganizationId, SourceId } from "../../../schema/ids";
import type { LedgerDb } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, selectOne, storeCall } from "../../../store/store-call";
import { stopGithubTargets } from "../../github/install/github-ingress-store";

export interface TeamScope {
  readonly keys: readonly string[];
  readonly teamIds: readonly string[];
}

export const linearTarget = (db: LedgerDb, id: string, scope: TeamScope) =>
  selectOne(
    db,
    Schema.Struct({
      org_id: OrganizationId,
      source_id: SourceId,
      team_id: Schema.String,
    }),
    sql`
    select i.org_id, i.source_id, t.team_id from ledger.linear_installs i
    join ledger.linear_teams t on t.org_id = i.org_id and t.source_id = i.source_id
    left join ledger.source_targets target on target.org_id = i.org_id
      and target.source_id = i.source_id and target.target = t.team_id
    where i.organization_id = ${id} and i.state = 'active'
      and (t.team_id = any(${textArray(scope.teamIds)}) or t.key = any(${textArray(scope.keys)}))
    order by (target.state = 'recording') desc nulls last, t.team_id
    limit 1`
  );

const Install = Schema.Struct({ source_id: SourceId });

const activeInstall = (org: string, organizationId: string) =>
  sql`org_id = ${org} and organization_id = ${organizationId} and state = 'active'`;

const Team = Schema.Struct({
  team_id: Schema.String,
  key: Schema.String,
  name: Schema.String,
  issue_count: Schema.Int,
  recording: Schema.Boolean,
});

export const linearTeams = (
  db: LedgerDb,
  org: string,
  organizationId: string
) =>
  Effect.gen(function* () {
    const install = yield* selectOne(
      db,
      Install,
      sql`select source_id from ledger.linear_installs where ${activeInstall(org, organizationId)}`
    );
    if (Option.isNone(install)) {
      return Option.none<readonly (typeof Team.Type)[]>();
    }
    const teams = yield* select(
      db,
      Team,
      sql`
      select t.team_id, t.key, t.name, t.issue_count,
        coalesce(target.state = 'recording', false) as recording
      from ledger.linear_teams t
      left join ledger.source_targets target on target.org_id = t.org_id
        and target.source_id = t.source_id and target.target = t.team_id
      where t.org_id = ${org} and t.source_id = ${install.value.source_id}
      order by t.issue_count desc, t.key`
    );
    return Option.some(teams);
  });

export interface LinearTeamChoice {
  readonly organizationId: string;
  readonly teamIds: readonly string[];
}

export const chooseLinearTeams = (
  db: LedgerDb,
  actor: { readonly orgId: string; readonly userId: string },
  { organizationId, teamIds }: LinearTeamChoice
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const org = actor.orgId;
      const {
        rows: [install],
      } = await tx.execute<{ source_id: string }>(sql`
      select source_id from ledger.linear_installs where ${activeInstall(org, organizationId)}
      for update`);
      if (!install) {
        return false;
      }
      const source = install.source_id;
      const { rows: known } = await tx.execute<{ team_id: string }>(sql`
      select team_id from ledger.linear_teams where org_id = ${org} and source_id = ${source}
        and team_id = any(${textArray(teamIds)})`);
      const picked = known.map(({ team_id }) => team_id);
      const { rows: dropped } = await tx.execute<{ target: string }>(sql`
      select target from ledger.source_targets where org_id = ${org} and source_id = ${source}
        and state = 'recording' and not (target = any(${textArray(picked)}))`);
      await stopGithubTargets(
        tx,
        { org_id: org, source_id: source },
        dropped.map(({ target }) => target)
      );
      await tx.execute(sql`
      insert into ledger.source_targets (org_id, source_id, target, state, backfill_days, chosen_by, chosen_at)
      select ${org}, ${source}, team, 'recording', 0, ${actor.userId}, now()
      from unnest(${textArray(picked)}) as team
      on conflict (org_id, source_id, target) do update set state = 'recording',
        chosen_by = excluded.chosen_by, chosen_at = excluded.chosen_at`);
      return true;
    })
  ).pipe(Effect.withSpan("LinearTeams.choose"));
