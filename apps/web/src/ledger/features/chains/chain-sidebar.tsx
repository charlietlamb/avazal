import type { Chain } from "@/ledger/api/contract/chain";
import { Panel } from "@/ledger/components/panel/panel";
import { PersonStack } from "@/ledger/components/person-avatar/person-stack";
import { StateIcon } from "@/ledger/components/state-icon/state-icon";
import { chainDeploy } from "@/ledger/features/chains/chain-deploy";
import { ChainDeployProperty } from "@/ledger/features/chains/chain-deploy-property";
import { chainFacts } from "@/ledger/features/chains/chain-facts";
import { linkedOf } from "@/ledger/features/chains/chain-joins";
import { ChainLinked } from "@/ledger/features/chains/chain-linked";
import { chainOrigin } from "@/ledger/features/chains/chain-origin";
import { ChainOriginProperty } from "@/ledger/features/chains/chain-origin-property";
import { ChainProperty } from "@/ledger/features/chains/chain-property";
import { ChainPropertyValue } from "@/ledger/features/chains/chain-property-value";
import { chainStateView } from "@/ledger/features/chains/chain-state-view";
import { ChainWaiting } from "@/ledger/features/chains/chain-waiting";
import { factStamp } from "@/ledger/features/timeline/timeline-time";

export function ChainSidebar({ chain }: { readonly chain: Chain }) {
  const { icon, label } = chainStateView(chain);
  const { started, ended } = chainFacts(chain);
  const origin = chainOrigin(chain);
  const deploy = chainDeploy(chain.items);
  return (
    <Panel.Aside>
      <ChainProperty label="State">
        <div className="flex items-center gap-2">
          <StateIcon state={icon} />
          <ChainPropertyValue>{label}</ChainPropertyValue>
        </div>
      </ChainProperty>
      {deploy && <ChainDeployProperty deploy={deploy} />}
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
      <ChainLinked key={chain.id} links={linkedOf(chain)} />
      <ChainWaiting rows={chain.waiting} />
    </Panel.Aside>
  );
}
