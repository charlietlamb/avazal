import type { IdentityTier } from "@avazal/ledger/schema/tier";
import type { Account, Person } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { isSourceKind } from "@/ledger/queries/compose-chain";

type Directory = ServerOutput<"people.directory">;

export const accountOf = (
  actor: string,
  name?: string,
  tier?: IdentityTier
): Account[] => {
  const kind = actor.split(":")[0] ?? "";
  return isSourceKind(kind)
    ? [
        {
          key: actor,
          kind,
          handle: name ?? actor.split(":").at(-1) ?? actor,
          ...(tier ? { tier } : {}),
        },
      ]
    : [];
};

export const composePeople = (directory: Directory) => ({
  items: directory.items.map(
    ({
      personId,
      name,
      email,
      image,
      member,
      lastSeenAt,
      accounts,
    }): Person => ({
      id: personId ?? accounts[0].actor,
      name,
      team: member,
      accounts: accounts.flatMap((account) =>
        accountOf(account.actor, account.name, account.tier)
      ),
      ...(personId ? { personId: personId as Person["personId"] } : {}),
      ...(email ? { email } : {}),
      ...(image ? { image } : {}),
      ...(lastSeenAt ? { lastSeenAt } : {}),
    })
  ),
});
