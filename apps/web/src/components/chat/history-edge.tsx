import type { ReactNode } from "react";
import { useBackfillPercent } from "@/chat/use-backfill-percent";
import { BackfillProgress } from "@/components/chat/backfill-progress";
import { HistorySkeletonRows } from "@/components/chat/history-skeleton-rows";

export function HistoryEdge({
  backfilling,
  hasOlder,
  intro,
  provider,
}: {
  readonly backfilling: boolean;
  readonly hasOlder: boolean;
  readonly intro: ReactNode;
  readonly provider: string | null;
}) {
  const percent = useBackfillPercent();
  if (!hasOlder) {
    return <div data-history-edge="">{intro}</div>;
  }
  return (
    <div className="flex flex-col" data-history-edge="">
      {backfilling ? (
        <BackfillProgress percent={percent} provider={provider} />
      ) : null}
      <HistorySkeletonRows />
    </div>
  );
}
