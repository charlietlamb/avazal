import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Panel } from "@/ledger/components/panel/panel";
import { PanelCrumbHeader } from "@/ledger/components/panel/panel-crumb-header";
import { ChainHeading } from "@/ledger/features/chains/chain-heading";
import { CHAIN_PLACEHOLDERS } from "@/ledger/features/chains/chain-placeholders";

const [PLACEHOLDER] = CHAIN_PLACEHOLDERS;

export function ChainPageSkeleton() {
  return (
    <Panel>
      <SkeletonScope>
        <div aria-label="Loading chain" className="contents" role="status">
          <PanelCrumbHeader parent="Chains" to="/chains">
            {PLACEHOLDER?.key}
          </PanelCrumbHeader>
          <Panel.Split>
            <Panel.Main>
              {PLACEHOLDER ? <ChainHeading chain={PLACEHOLDER} /> : null}
            </Panel.Main>
          </Panel.Split>
        </div>
      </SkeletonScope>
    </Panel>
  );
}
