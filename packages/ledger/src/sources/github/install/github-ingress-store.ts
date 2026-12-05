import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { OrganizationId, SourceId } from "../../../schema/ids";
import type {
  LedgerDb,
  LedgerReader,
  LedgerTx,
} from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { selectOne, storeCall } from "../../../store/store-call";

const GITHUB_CHOOSER = "github";

export const lockGithubInstallation = (tx: LedgerTx, id: string) =>
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`ledger.github:${id}`}))`
  );

export const githubRevision = (installationId: ReturnType<typeof sql>) =>
  sql`(select coalesce(max(revision), 0)::text
    from ledger.github_install_notices where installation_id = ${installationId})`;

const Revision = Schema.Struct({ revision: Schema.String });
export const readGithubRevision = (db: LedgerReader, installationId: string) =>
  selectOne(
    db,
    Revision,
    sql`select ${githubRevision(sql`${installationId}`)} as revision`
  );

export const githubTarget = (
  db: LedgerDb,
  installation: string,
  repo: string,
  owner: string
) =>
  selectOne(
    db,
    Schema.Struct({
      org_id: OrganizationId,
      source_id: SourceId,
      generation: Schema.Int,
    }),
    sql`
    select i.org_id, i.source_id, t.generation from ledger.github_installs i
    join ledger.source_targets t on t.org_id = i.org_id and t.source_id = i.source_id
    where i.installation_id = ${installation} and i.account_id = ${owner} and i.state = 'active'
      and t.target = ${repo} and t.state = 'recording'`
  );

interface Binding {
  readonly org_id: string;
  readonly source_id: string;
}

export const stopGithubTargets = async (
  tx: LedgerTx,
  binding: Binding,
  repos?: readonly string[]
) => {
  const { org_id: org, source_id: source } = binding;
  await tx.execute(
    sql`select id from ledger.sources where org_id = ${org} and id = ${source} for update`
  );
  const targets =
    repos === undefined ? sql`` : sql`and target = any(${textArray(repos)})`;
  await tx.execute(sql`
    with stopped as (
      update ledger.source_targets set state = 'stopped', generation = generation + 1
      where org_id = ${org} and source_id = ${source} and state = 'recording' ${targets}
      returning target
    )
    update ledger.deliveries set state = 'failed', reason = 'stale_generation', payload = null,
      lease_token = null, lease_until = null
    where org_id = ${org} and source_id = ${source} and state in ('pending', 'leased', 'held')
      and key_scope in (select ${`ledger:${org}:${source}:`} || target from stopped)`);
};

export const applyGithubNotice = (
  db: LedgerDb,
  id: string,
  digest: string,
  notice: {
    readonly state?: "paused" | "revoked";
    readonly repos?: readonly string[];
    readonly added?: readonly string[];
  }
) =>
  storeCall(() =>
    db.transaction(async (tx) => {
      await lockGithubInstallation(tx, id);
      const received = await tx.execute(sql`
      insert into ledger.github_install_notices (installation_id, digest) values (${id}, ${digest})
      on conflict do nothing returning revision`);
      if (received.rows.length === 0) {
        return;
      }
      const {
        rows: [binding],
      } = await tx.execute<{
        org_id: string;
        source_id: string;
        state: string;
      }>(sql`
      select org_id, source_id, state from ledger.github_installs where installation_id = ${id}`);
      if (
        !binding ||
        binding.state === "disconnected" ||
        binding.state === "revoked"
      ) {
        return;
      }
      await stopGithubTargets(tx, binding, notice.repos);
      if (notice.added?.length && binding.state === "active") {
        await tx.execute(sql`
        insert into ledger.source_targets (org_id, source_id, target, state, backfill_days, chosen_by, chosen_at)
        select ${binding.org_id}, ${binding.source_id}, repo, 'recording', 0, ${GITHUB_CHOOSER}, now()
        from unnest(${textArray(notice.added)}) as repo
        on conflict (org_id, source_id, target) do update set state = 'recording',
          chosen_by = excluded.chosen_by, chosen_at = excluded.chosen_at`);
      }
      if (notice.state !== undefined) {
        await tx.execute(
          sql`update ledger.github_installs set state = ${notice.state} where installation_id = ${id}`
        );
      }
    })
  );
