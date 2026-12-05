import { Panel } from "@/ledger/components/panel/panel";
import { ChainList } from "@/ledger/features/chains/chain-list";
import { ChainsToolbar } from "@/ledger/features/chains/chains-toolbar";

export function ChainsPage() {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Chains</Panel.Title>
      </Panel.Header>
      <ChainsToolbar />
      <ChainList />
    </Panel>
  );
}
