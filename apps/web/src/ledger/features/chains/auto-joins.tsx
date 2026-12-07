import type { Chain } from "@/ledger/api/contract/chain";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { AutoJoinRow } from "@/ledger/features/chains/auto-join-row";
import { joinsOf } from "@/ledger/features/chains/chain-auto-links";
import type { LinkDecision } from "@/ledger/queries/suggestion-queries";

const SECTIONS = [
  { label: "Linked by you", links: "confirmedLinks", restore: "confirm" },
  { label: "Linked automatically", links: "autoLinks", restore: "undo" },
] as const satisfies readonly {
  label: string;
  links: "autoLinks" | "confirmedLinks";
  restore: LinkDecision;
}[];

export function AutoJoins({ chain }: { readonly chain: Chain }) {
  return SECTIONS.map(({ label, links, restore }) => {
    const joins = joinsOf(chain, chain[links]);
    return joins.length === 0 ? null : (
      <AsideSection count={joins.length} key={label} label={label}>
        <ul className="flex flex-col">
          {joins.map((join) => (
            <li key={join.id}>
              <AutoJoinRow join={join} restore={restore} />
            </li>
          ))}
        </ul>
      </AsideSection>
    );
  });
}
