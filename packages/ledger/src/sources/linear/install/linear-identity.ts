import { Effect } from "effect";
import { appendIdentities } from "../../../links/store/identity-repository";
import { ActorKey } from "../../../schema/envelope";
import { personOf } from "../../../schema/person-of";
import type { LedgerDb } from "../../../store/ledger-db";
import { storeCall } from "../../../store/store-call";

export const LINEAR_ACCOUNT_METHOD = "linear-account";

export const assertLinearIdentity = (
  db: LedgerDb,
  orgId: string,
  account: { readonly linearUserId: string; readonly userId: string }
) =>
  storeCall(() =>
    appendIdentities(db, orgId, [
      {
        actor: ActorKey.make(`linear:user:${account.linearUserId}`),
        personId: personOf(account.userId),
        op: "assert",
        tier: "verified",
        confidence: 1,
        method: LINEAR_ACCOUNT_METHOD,
      },
    ])
  ).pipe(Effect.withSpan("LinearIdentity.assert"));
