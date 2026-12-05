import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import { SourceId } from "../../../schema/ids";
import type { LedgerDb } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, selectOne, storeCall } from "../../../store/store-call";
import {
  lockGithubInstallation,
  stopGithubTargets,
} from "./github-ingress-store";

const connected = (orgId: string, installationId: string) =>
  sql`org_id = ${orgId} and installation_id = ${installationId} and state in ('active', 'paused')`;

export const recordingGithubRepos = (
  db: LedgerDb,
  orgId: string,
  installationId: string
) =>
  Effect.gen(function* () {
    const binding = yield* selectOne(
      db,
      Schema.Struct({ source_id: SourceId }),
      sql`select source_id from ledger.github_installs where ${connected(orgId, installationId)}`
    );
    if (Option.isNone(binding)) {
      return Option.none<ReadonlySet<string>>();
    }
    const rows = yield* select(
      db,
      Schema.Struct({ target: Schema.String }),
      sql`select target from ledger.source_targets
        where org_id = ${orgId} and source_id = ${binding.value.source_id} and state = 'recording'`
    );
    return Option.some(new Set(rows.map(({ target }) => target)));
  });

export const saveGithubRepos = (
  db: LedgerDb,
  actor: { readonly orgId: string; readonly userId: string },
  installationId: string,
  repos: readonly string[]
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await lockGithubInstallation(tx, installationId);
      const {
        rows: [binding],
      } = await tx.execute<{ org_id: string; source_id: string }>(sql`
      select org_id, source_id from ledger.github_installs
      where ${connected(actor.orgId, installationId)} for update`);
      if (!binding) {
        return false;
      }
      const { rows: dropped } = await tx.execute<{ target: string }>(sql`
      select target from ledger.source_targets
      where org_id = ${binding.org_id} and source_id = ${binding.source_id}
        and state = 'recording' and not (target = any(${textArray(repos)}))`);
      await stopGithubTargets(
        tx,
        binding,
        dropped.map(({ target }) => target)
      );
      await tx.execute(sql`
      insert into ledger.source_targets (org_id, source_id, target, state, backfill_days, chosen_by, chosen_at)
      select ${binding.org_id}, ${binding.source_id}, repo, 'recording', 0, ${actor.userId}, now()
      from unnest(${textArray(repos)}) as repo
      on conflict (org_id, source_id, target) do update set state = 'recording',
        chosen_by = excluded.chosen_by, chosen_at = excluded.chosen_at`);
      return true;
    })
  );
