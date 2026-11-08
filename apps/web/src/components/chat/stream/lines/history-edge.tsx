import { ALL_HISTORY } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import type { ReactNode } from "react";
import type { OlderMessages } from "@/chat/messages/history/use-older-messages";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { HistoryCutLine } from "@/components/chat/stream/lines/history-cut-line";
import { HistoryEdgeLine } from "@/components/chat/stream/lines/history-edge-line";

export function HistoryEdge({
  backfilling,
  historyCut,
  older,
  hasOlder,
  intro,
  provider,
}: {
  readonly backfilling: boolean;
  readonly historyCut: boolean;
  readonly older: OlderMessages;
  readonly hasOlder: boolean;
  readonly intro: ReactNode;
  readonly provider: string | null;
}) {
  const { historyDays, workspaceId } = useChatDirectory();
  if (!hasOlder) {
    return (
      <div data-history-edge="">
        {historyCut && historyDays !== ALL_HISTORY && workspaceId !== null ? (
          <HistoryCutLine days={historyDays} workspaceId={workspaceId} />
        ) : (
          intro
        )}
      </div>
    );
  }
  if (backfilling) {
    return (
      <div data-history-edge="">
        <HistoryEdgeLine>
          <RingSpinner className="text-ink-muted" size={12} strokeWidth={2} />
          <span className="text-ink-muted">
            {`Importing older messages${provider === null ? "" : ` from ${provider}`}…`}
          </span>
        </HistoryEdgeLine>
      </div>
    );
  }
  if (older.loading) {
    return <div aria-busy="true" className="h-8" data-history-edge="" />;
  }
  return (
    <div className="flex flex-col" data-history-edge="">
      <Button
        className="self-center text-xs"
        onClick={older.load}
        variant="quiet"
      >
        Load earlier messages
      </Button>
    </div>
  );
}
