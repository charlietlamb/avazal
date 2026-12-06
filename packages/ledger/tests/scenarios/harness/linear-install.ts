import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { LedgerDatabase } from "../../../src/db/ledger-database";
import { bindLinear } from "../../../src/sources/linear/install/linear-connections";
import { execute, rows } from "../../support/test-store";
import { LINEAR_TEAM } from "../org/linear-events";

export const installLinear = (orgId: string, organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    yield* bindLinear(
      db,
      { orgId, userId: "usr_admin" },
      {
        id: organizationId,
        name: "Avazal",
        urlKey: "avazal",
        teams: [
          { id: LINEAR_TEAM, key: "ENG", name: "Engineering", issueCount: 5 },
        ],
      }
    ).pipe(Effect.orDie);
    const [install] = yield* rows<{ source_id: string }>(
      sql`select source_id from ledger.linear_installs where organization_id = ${organizationId}`
    );
    yield* execute(sql`insert into ledger.source_targets (org_id, source_id, target, state, chosen_by, chosen_at)
      values (${orgId}, ${install?.source_id}, ${LINEAR_TEAM}, 'recording', 'usr_admin', now())
      on conflict do nothing`);
  });
