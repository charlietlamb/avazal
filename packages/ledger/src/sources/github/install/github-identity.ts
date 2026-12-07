import { Effect } from "effect";
import { appendIdentities } from "../../../links/store/identity-repository";
import { ActorKey } from "../../../schema/envelope";
import type { IdentityAssertion } from "../../../schema/identity";
import { personOf } from "../../../schema/person-of";
import type { LedgerDb } from "../../../store/ledger-db";
import { storeCall } from "../../../store/store-call";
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
