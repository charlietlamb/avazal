import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Panel } from "@/ledger/components/panel/panel";
import { ChainHeading } from "@/ledger/features/chains/chain-heading";
import { CHAIN_PLACEHOLDERS } from "@/ledger/features/chains/chain-placeholders";

const [PLACEHOLDER] = CHAIN_PLACEHOLDERS;

export function ChainPageSkeleton() {
  return (
    <Panel>
      <SkeletonScope label="Loading chain">
        <Panel.Header title={PLACEHOLDER?.key}>
          <Panel.DetailActions />
        </Panel.Header>
        <Panel.Split>
          <Panel.Main>
            {PLACEHOLDER ? <ChainHeading chain={PLACEHOLDER} /> : null}
          </Panel.Main>
        </Panel.Split>
      </SkeletonScope>
    </Panel>
  );
}
