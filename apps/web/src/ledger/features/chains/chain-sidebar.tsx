import type { Chain } from "@/ledger/api/contract/chain";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { Panel } from "@/ledger/components/panel/panel";
import { PersonStack } from "@/ledger/components/person-avatar/person-stack";
import { chainFacts } from "@/ledger/features/chains/chain-facts";
import { ChainLinkRow } from "@/ledger/features/chains/chain-link-row";
import { chainLinks } from "@/ledger/features/chains/chain-links";
import { chainOrigin } from "@/ledger/features/chains/chain-origin";
import { ChainOriginProperty } from "@/ledger/features/chains/chain-origin-property";
import { ChainProperty } from "@/ledger/features/chains/chain-property";
import { ChainPropertyValue } from "@/ledger/features/chains/chain-property-value";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";
import { ChainWaiting } from "@/ledger/features/chains/chain-waiting";
import { factStamp } from "@/ledger/features/timeline/timeline-time";

export function ChainSidebar({ chain }: { readonly chain: Chain }) {
  const { started, ended } = chainFacts(chain);
  const links = chainLinks(chain.items);
  const origin = chainOrigin(chain);
  return (
    <Panel.Aside>
      <ChainProperty label="State">
        <div className="flex items-center gap-2">
          <ChainStateIcon state={chain.state} />
          <ChainPropertyValue>{STATE_LABEL[chain.state]}</ChainPropertyValue>
        </div>
      </ChainProperty>
      {origin && <ChainOriginProperty origin={origin} />}
      {chain.people.length > 0 && (
        <ChainProperty label="People">
          <PersonStack people={chain.people} />
        </ChainProperty>
      )}
      {started !== undefined && (
        <ChainProperty label="Started">
          <ChainPropertyValue>{factStamp(started)}</ChainPropertyValue>
        </ChainProperty>
      )}
      {ended !== undefined && (
        <ChainProperty label={ended.label}>
          <ChainPropertyValue>{factStamp(ended.at)}</ChainPropertyValue>
        </ChainProperty>
      )}
      {links.length > 0 && (
        <AsideSection className="pt-5" count={links.length} label="Linked">
          {links.map((link) => (
            <ChainLinkRow key={link.id} link={link} />
          ))}
        </AsideSection>
      )}
      <ChainWaiting rows={chain.waiting} />
    </Panel.Aside>
  );
}
