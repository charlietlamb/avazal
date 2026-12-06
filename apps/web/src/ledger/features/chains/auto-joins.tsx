import type { Chain } from "@/ledger/api/contract/chain";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { AutoJoinRow } from "@/ledger/features/chains/auto-join-row";
import { autoJoins } from "@/ledger/features/chains/chain-auto-links";

export function AutoJoins({ chain }: { readonly chain: Chain }) {
  const joins = autoJoins(chain);
  if (joins.length === 0) {
    return null;
  }
  return (
    <AsideSection count={joins.length} label="Linked automatically">
      <ul className="flex flex-col">
        {joins.map((join) => (
          <li key={join.id}>
            <AutoJoinRow join={join} />
          </li>
        ))}
      </ul>
    </AsideSection>
  );
}
