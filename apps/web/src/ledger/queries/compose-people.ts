import { accountName } from "@avazal/ledger/identity/person-actor";
import type { IdentityTier } from "@avazal/ledger/schema/tier";
import type { Account, Person } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { bySource } from "@/ledger/lib/by-source";
import { isSourceKind } from "@/ledger/queries/compose-chain";
import type { People } from "@/ledger/queries/compose-inbox";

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
          handle: name ?? accountName(actor),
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
      team,
      lastSeenAt,
      latest,
      accounts,
    }): Person => ({
      id: personId ?? accounts[0].actor,
      name,
      member,
      team,
      accounts: bySource(
        accounts.flatMap((account) =>
          accountOf(account.actor, account.name, account.tier)
        )
      ),
      ...(personId ? { personId: personId as Person["personId"] } : {}),
      ...(email ? { email } : {}),
      ...(image ? { image } : {}),
      ...(lastSeenAt ? { lastSeenAt } : {}),
      ...(latest ? { latest: latest as Person["latest"] } : {}),
    })
  ),
});

export const peopleRefs = ({
  items,
}: ReturnType<typeof composePeople>): People =>
  new Map(
    items.flatMap(({ personId, name, image }) =>
      personId
        ? [[personId, { id: personId, name, ...(image ? { image } : {}) }]]
        : []
    )
  );
