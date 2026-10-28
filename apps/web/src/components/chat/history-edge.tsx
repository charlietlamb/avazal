import { Button } from "@avazal/ui/components/button";
import type { ReactNode } from "react";
import { useBackfillPercent } from "@/chat/use-backfill-percent";
import type { OlderMessages } from "@/chat/use-older-messages";
import { BackfillProgress } from "@/components/chat/backfill-progress";

export function HistoryEdge({
  backfilling,
  older,
  hasOlder,
  intro,
  provider,
}: {
  readonly backfilling: boolean;
  readonly older: OlderMessages;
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
      <Button
        aria-busy={older.loading}
        className="self-center text-xs"
        disabled={older.loading}
        onClick={older.load}
        variant="quiet"
      >
        {older.loading ? "Loading earlier messages…" : "Load earlier messages"}
      </Button>
    </div>
  );
}
