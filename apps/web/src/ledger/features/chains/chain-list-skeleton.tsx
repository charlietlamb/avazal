import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ChainSummary } from "@/ledger/api/contract/chain";
import { ChainGroup } from "@/ledger/features/chains/chain-group";
import { ChainListFrame } from "@/ledger/features/chains/chain-list-frame";

const PLACEHOLDER_TITLES = [
  "Retry failed webhook deliveries once",
  "Backfill Slack history for every channel",
  "Ledger test: webhook check",
  "Name the Slack channel in an event",
  "Person merge rules",
  "Rework chain heads around tickets",
] as const;

const placeholders: readonly ChainSummary[] = PLACEHOLDER_TITLES.map(
  (title, index) => ({
    id: `placeholder-${index}`,
    key: `ENG-${400 + index}`,
    title,
    state: "todo",
    sources: [],
    people: [],
    lastEventAt: new Date(0).toISOString(),
  })
);

export function ChainListSkeleton() {
  return (
    <SkeletonScope>
      <div aria-label="Loading chains" className="contents" role="status">
        <ChainListFrame>
          <ChainGroup chains={placeholders} title="Open" />
        </ChainListFrame>
      </div>
    </SkeletonScope>
  );
}
