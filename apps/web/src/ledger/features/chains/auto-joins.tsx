import type { Chain } from "@/ledger/api/contract/chain";
import { AutoJoinRow } from "@/ledger/features/chains/auto-join-row";
import { autoJoins } from "@/ledger/features/chains/chain-auto-links";

export function AutoJoins({ chain }: { readonly chain: Chain }) {
  const joins = autoJoins(chain);
  if (joins.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex h-7 items-center gap-1.5">
        <div className="font-medium text-ink-muted text-label/4.5">
          Linked automatically
        </div>
        <div className="grow basis-0" />
        <div className="shrink-0 text-ink-faint text-xs/4">{joins.length}</div>
      </div>
      <ul className="flex flex-col">
        {joins.map((join) => (
          <li key={join.id}>
            <AutoJoinRow join={join} />
          </li>
        ))}
      </ul>
    </section>
  );
}
