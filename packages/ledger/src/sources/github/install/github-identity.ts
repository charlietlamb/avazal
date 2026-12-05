import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { appendIdentities } from "../../../links/store/identity-repository";
import { ActorKey } from "../../../schema/envelope";
import type { IdentityAssertion } from "../../../schema/identity";
import { personOf } from "../../../schema/person-of";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, storeCall } from "../../../store/store-call";
import { actorKey } from "../drafted";

export const GITHUB_ACCOUNT_METHOD = "github-account";

interface LinkedAccount {
  readonly login: string;
  readonly userId: string;
}

const identityOf = ({ login, userId }: LinkedAccount): IdentityAssertion => ({
  actor: ActorKey.make(actorKey({ login })),
  personId: personOf(userId),
  op: "assert",
  tier: "verified",
  confidence: 1,
  method: GITHUB_ACCOUNT_METHOD,
});

export const assertGithubIdentities = (
  db: LedgerDb,
  orgId: string,
  accounts: readonly LinkedAccount[]
) =>
  accounts.length === 0
    ? Effect.succeed([])
    : storeCall(() => appendIdentities(db, orgId, accounts.map(identityOf)));

const Installer = Schema.Struct({
  login: Schema.String,
  userId: Schema.String,
});

export const backfillGithubIdentities = (db: LedgerDb, orgId: string) =>
  select(
    db,
    Installer,
    sql`
    select i.account as login, s.created_by as "userId"
    from ledger.github_installs i
    join ledger.sources s on s.org_id = i.org_id and s.id = i.source_id
    where i.org_id = ${orgId} and i.account_type = 'User' and i.state in ('active', 'paused')
      and not exists (
        select 1 from ledger.identity_log l
        where l.org_id = i.org_id and l.actor = 'github:user:' || i.account
          and l.person_id = 'per_' || encode(convert_to(s.created_by, 'UTF8'), 'hex')
      )`
  ).pipe(
    Effect.flatMap((installers) =>
      assertGithubIdentities(db, orgId, installers)
    ),
    Effect.withSpan("GithubIdentity.backfill")
  );
