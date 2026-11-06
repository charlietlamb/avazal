import type { Conversation, ReadCursor } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import type { PendingEntries } from "@/chat/composer/use-pending-messages";
import type { StreamItem } from "@/chat/stream-items";
import type { OlderMessages } from "@/chat/use-older-messages";
import { HistoryEdge } from "@/components/chat/history-edge";
import { JumpToUnread } from "@/components/chat/jump-to-unread";
import { MessageLoading } from "@/components/chat/message-loading";
import { MessageStreamRow } from "@/components/chat/message-stream-row";
import { useAutoRead } from "@/components/chat/use-auto-read";
import { useKeptJump } from "@/components/chat/use-kept-jump";
import { useReadLine } from "@/components/chat/use-read-line";
import { useStickToBottom } from "@/components/chat/use-stick-to-bottom";
import { useStreamVirtualizer } from "@/components/chat/use-stream-virtualizer";
import { useUnreadLine } from "@/components/chat/use-unread-line";
import { useWatchedArrivals } from "@/components/chat/use-watched-arrivals";
import { VirtualRows } from "@/components/chat/virtual-rows";
import { whenIdle } from "@/lib/when-idle";

const continues = (next: StreamItem | undefined) =>
  next?.kind === "message" && next.grouped;

const targetIndex = (
  items: readonly StreamItem[],
  targetMessage: string | undefined
) => {
  const index = items.findIndex(
    (item) => item.kind === "message" && item.message.id === targetMessage
  );
  return targetMessage === undefined || index === -1 ? undefined : index;
};

const channelName = (conversation: Conversation) =>
  conversation.kind === "channel" || conversation.kind === "private"
    ? conversation.name
    : null;

const BACKFILL_RECHECK_MS = 10_000;

const NO_PENDING: PendingEntries = new Map();

interface StreamAutoRead {
  readonly cursor: ReadCursor | null;
  readonly enabled: boolean;
  readonly messages: readonly ChatMessage[];
}

export function MessageStream({
  autoRead,
  backfilling,
  conversation,
  footer,
  hasOlder,
  historyCut,
  intro,
  items: arrived,
  lead,
  loading = false,
  older,
  pending = NO_PENDING,
  provider,
  targetMessage,
}: {
  readonly autoRead: StreamAutoRead;
  readonly targetMessage?: string;
  readonly backfilling: boolean;
  readonly conversation: Conversation;
  readonly footer?: ReactNode;
  readonly hasOlder: boolean;
  readonly historyCut: boolean;
  readonly intro: ReactNode;
  readonly items: readonly StreamItem[];
  readonly lead?: ReactNode;
  readonly loading?: boolean;
  readonly older: OlderMessages;
  readonly pending?: PendingEntries;
  readonly provider: string | null;
}) {
  const channel = channelName(conversation);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const items = useReadLine({
    conversationId: conversation.id,
    items: useWatchedArrivals({
      atBottom,
      conversationId: conversation.id,
      items: arrived,
      loading,
    }),
  });
  const stream = useStreamVirtualizer({
    anchorTo: "end",
    keys: items.map((item) => item.key),
    scroller,
  });
  const target = targetIndex(items, targetMessage);
  const stick = useStickToBottom({
    content,
    loading,
    onBottomChange: setAtBottom,
    onNearTop: hasOlder ? older.load : undefined,
    resetKey: `${conversation.id}:${targetMessage ?? "latest"}`,
    scroller,
    sent: [...pending.keys()].at(-1),
    target,
    virtualizer: stream.virtualizer,
  });
  const line = useUnreadLine({
    atBottom,
    conversationId: conversation.id,
    items,
    virtualizer: stream.virtualizer,
  });
  const jump = useKeptJump(conversation.id, line.jumpable);
  useAutoRead({
    conversationId: conversation.id,
    cursor: autoRead.cursor,
    enabled: autoRead.enabled && line.caughtUp,
    messages: autoRead.messages,
    threadRootId: null,
  });
  const edge = loading ? (
    <MessageLoading />
  ) : (
    <HistoryEdge
      backfilling={backfilling}
      hasOlder={hasOlder}
      historyCut={historyCut}
      intro={channel === null || items.length === 0 ? intro : null}
      older={older}
      provider={provider}
    />
  );
  const recheckOlder = useEffectEvent(() => older.load());
  const warmOlder = useEffectEvent(() => older.warm());
  useEffect(() => {
    if (!hasOlder || loading) {
      return;
    }
    return whenIdle(warmOlder);
  }, [hasOlder, loading, conversation.id]);
  useEffect(() => {
    if (!backfilling) {
      return;
    }
    recheckOlder();
    const timer = setInterval(recheckOlder, BACKFILL_RECHECK_MS);
    return () => clearInterval(timer);
  }, [backfilling]);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className="data-thumb-held:skeleton-rows flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]"
        onScroll={() => {
          stick.onScroll();
          line.track();
        }}
        ref={scroller}
      >
        {jump === null && lead === undefined ? null : (
          <div className="sticky top-0 z-20 h-0 shrink-0">
            <div className="pointer-events-none relative flex min-h-12 items-center gap-3 px-6 py-2">
              {lead}
              {jump === null ? null : (
                <JumpToUnread
                  count={jump.count}
                  hidden={line.jumpable === null}
                  onJump={line.jump}
                  onMarkRead={line.markRead}
                  since={jump.since}
                />
              )}
            </div>
          </div>
        )}
        <div
          className={cn(
            "flex min-h-full shrink-0 flex-col justify-end",
            footer ? null : "pb-1"
          )}
          ref={content}
        >
          {edge}
          <VirtualRows
            key={conversation.id}
            linked={target}
            renderRow={(row) => {
              const item = items[row];
              return item === undefined ? null : (
                <MessageStreamRow
                  channel={channel}
                  continued={continues(items[row + 1])}
                  conversation={conversation}
                  item={item}
                  outgoing={
                    item.kind === "message"
                      ? pending.get(item.message.id)
                      : undefined
                  }
                />
              );
            }}
            stream={stream}
          />
          {footer ? (
            <div className="sticky bottom-0 z-10 mt-1 bg-[linear-gradient(to_top,var(--color-panel)_34px,transparent_34px)]">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
