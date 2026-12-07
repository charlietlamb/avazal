import type { Chain } from "@/ledger/api/contract/chain";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { joinsOf } from "@/ledger/features/chains/chain-joins";
import { LinkedByYouRow } from "@/ledger/features/chains/linked-by-you-row";

export function LinkedByYou({ chain }: { readonly chain: Chain }) {
  const joins = joinsOf(chain);
  return joins.length === 0 ? null : (
    <AsideSection count={joins.length} label="Linked by you">
      <ul className="flex flex-col">
        {joins.map((join) => (
          <li key={join.id}>
            <LinkedByYouRow join={join} />
          </li>
        ))}
      </ul>
    </AsideSection>
  );
}
