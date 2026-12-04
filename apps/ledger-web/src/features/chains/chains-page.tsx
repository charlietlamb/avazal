import { Panel } from "@/components/panel/panel";
import { ChainList } from "@/features/chains/chain-list";
import { ChainsToolbar } from "@/features/chains/chains-toolbar";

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
