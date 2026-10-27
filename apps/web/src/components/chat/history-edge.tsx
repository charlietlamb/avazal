import type { Conversation } from "@avazal/schema/chat";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ReactNode } from "react";
import { placeholderMessages } from "@/chat/placeholders";
import { useBackfillPercent } from "@/chat/use-backfill-percent";
import { BackfillProgress } from "@/components/chat/backfill-progress";
import { useChatDirectory } from "@/components/chat/chat-context";
import { StreamMessage } from "@/components/chat/message/stream-message";

const EDGE_ROWS = 2;

export function HistoryEdge({
  backfilling,
  conversation,
  hasOlder,
  intro,
  provider,
}: {
  readonly backfilling: boolean;
  readonly conversation: Conversation;
  readonly hasOlder: boolean;
  readonly intro: ReactNode;
  readonly provider: string | null;
}) {
  const percent = useBackfillPercent();
  const { now } = useChatDirectory();
  if (!hasOlder) {
    return <div data-history-edge="">{intro}</div>;
  }
  return (
    <div className="flex flex-col" data-history-edge="">
      {backfilling ? (
        <BackfillProgress percent={percent} provider={provider} />
      ) : null}
      <SkeletonScope>
        {placeholderMessages(conversation, now, EDGE_ROWS).map((message) => (
          <StreamMessage continued={false} key={message.id} message={message} />
        ))}
      </SkeletonScope>
    </div>
  );
}
