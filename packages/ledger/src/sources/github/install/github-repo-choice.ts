import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { type GithubScope, githubScopeOf } from "../../../schema/github-scope";
import { SourceId } from "../../../schema/ids";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, selectOne, storeCall } from "../../../store/store-call";
import {
  lockGithubInstallation,
  stopGithubTargets,
} from "./github-ingress-store";

const connected = (orgId: string, installationId: string) =>
  sql`org_id = ${orgId} and installation_id = ${installationId} and state in ('active', 'paused')`;

const lockedBinding = async (
  tx: LedgerTx,
  orgId: string,
  installationId: string
) => {
  await lockGithubInstallation(tx, installationId);
  const {
    rows: [binding],
  } = await tx.execute<{ org_id: string; source_id: string }>(sql`
  select org_id, source_id from ledger.github_installs
  where ${connected(orgId, installationId)} for update`);
  return binding;
};

interface GithubRecording {
  readonly repos: ReadonlySet<string>;
  readonly scope: GithubScope;
}

export const recordingGithubRepos = (
  db: LedgerDb,
  orgId: string,
  installationId: string
) =>
  Effect.gen(function* () {
    const binding = yield* selectOne(
      db,
      Schema.Struct({ source_id: SourceId, scope: Schema.Unknown }),
      sql`select source_id, scope from ledger.github_installs where ${connected(orgId, installationId)}`
    );
    if (Option.isNone(binding)) {
      return Option.none<GithubRecording>();
    }
    const rows = yield* select(
      db,
      Schema.Struct({ target: Schema.String }),
      sql`select target from ledger.source_targets
        where org_id = ${orgId} and source_id = ${binding.value.source_id} and state = 'recording'`
    );
    return Option.some<GithubRecording>({
      repos: new Set(rows.map(({ target }) => target)),
      scope: githubScopeOf(binding.value.scope),
    });
  });

export const stopUngrantedGithubRepos = (
  db: LedgerDb,
  orgId: string,
  installationId: string,
  granted: ReadonlySet<string>
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const binding = await lockedBinding(tx, orgId, installationId);
      if (!binding) {
        return false;
      }
      const { rows } = await tx.execute<{ target: string }>(sql`
      select target from ledger.source_targets
      where org_id = ${orgId} and source_id = ${binding.source_id} and state = 'recording'`);
      const ungranted = rows
        .map(({ target }) => target)
        .filter((target) => !granted.has(target));
      if (ungranted.length > 0) {
        await stopGithubTargets(tx, binding, ungranted);
      }
      return true;
    })
  );

export const setGithubScope = (
  db: LedgerDb,
  orgId: string,
  installationId: string,
  scope: GithubScope
) =>
  Effect.map(
    select(
      db,
      Schema.Struct({ installation_id: Schema.String }),
      sql`update ledger.github_installs set scope = ${JSON.stringify(scope)}::jsonb
        where ${connected(orgId, installationId)} returning installation_id`
    ),
    (rows) => rows.length > 0
  );

export const saveGithubRepos = (
  db: LedgerDb,
  actor: { readonly orgId: string; readonly userId: string },
  installationId: string,
  repos: readonly string[]
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      const binding = await lockedBinding(tx, actor.orgId, installationId);
      if (!binding) {
        return false;
      }
      const { rows: dropped } = await tx.execute<{ target: string }>(sql`
      select target from ledger.source_targets
      where org_id = ${binding.org_id} and source_id = ${binding.source_id}
        and state = 'recording' and not (target = any(${textArray(repos)}))`);
      if (dropped.length > 0) {
        await stopGithubTargets(
          tx,
          binding,
          dropped.map(({ target }) => target)
        );
      }
      await tx.execute(sql`
      insert into ledger.source_targets (org_id, source_id, target, state, backfill_days, chosen_by, chosen_at)
      select ${binding.org_id}, ${binding.source_id}, repo, 'recording', 0, ${actor.userId}, now()
      from unnest(${textArray([...new Set(repos)])}) as repo
      on conflict (org_id, source_id, target) do update set state = 'recording',
        chosen_by = excluded.chosen_by, chosen_at = excluded.chosen_at`);
      return true;
    })
  );
