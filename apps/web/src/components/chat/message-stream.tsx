import type { Conversation } from "@avazal/schema/chat";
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
import { useStickToBottom } from "@/components/chat/use-stick-to-bottom";
import { useUnreadLine } from "@/components/chat/use-unread-line";
import { whenIdle } from "@/lib/when-idle";

const continues = (next: StreamItem | undefined) =>
  next?.kind === "message" && next.grouped;

const channelName = (conversation: Conversation) =>
  conversation.kind === "channel" || conversation.kind === "private"
    ? conversation.name
    : null;

const BACKFILL_RECHECK_MS = 10_000;

const NO_PENDING: PendingEntries = new Map();

export function MessageStream({
  backfilling,
  conversation,
  footer,
  hasOlder,
  historyCut,
  intro,
  items,
  loading = false,
  older,
  onCaughtUpChange,
  pending = NO_PENDING,
  provider,
  targetMessage,
}: {
  readonly targetMessage?: string;
  readonly backfilling: boolean;
  readonly conversation: Conversation;
  readonly footer?: ReactNode;
  readonly hasOlder: boolean;
  readonly historyCut: boolean;
  readonly intro: ReactNode;
  readonly items: readonly StreamItem[];
  readonly loading?: boolean;
  readonly older: OlderMessages;
  readonly onCaughtUpChange?: (caughtUp: boolean) => void;
  readonly pending?: PendingEntries;
  readonly provider: string | null;
}) {
  const channel = channelName(conversation);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const stick = useStickToBottom({
    content,
    loading,
    onBottomChange: setAtBottom,
    onNearTop: hasOlder ? older.load : undefined,
    resetKey: `${conversation.id}:${targetMessage ?? "latest"}`,
    targetMessage,
    scroller,
  });
  const line = useUnreadLine({
    atBottom,
    conversationId: conversation.id,
    items,
    scroller,
  });
  const recheckOlder = useEffectEvent(() => older.load());
  const warmOlder = useEffectEvent(() => older.warm());
  useEffect(() => {
    if (!hasOlder || loading) {
      return;
    }
    return whenIdle(warmOlder);
  }, [hasOlder, loading, conversation.id]);
  useEffect(() => {
    onCaughtUpChange?.(line.caughtUp);
  }, [line.caughtUp, onCaughtUpChange]);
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
      {line.jumpable === null ? null : (
        <JumpToUnread
          count={line.jumpable.count}
          onJump={line.jump}
          onMarkRead={line.markRead}
          since={line.jumpable.since}
        />
      )}
      <div
        className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]"
        onScroll={(event) => {
          stick.onScroll();
          line.track(event.currentTarget);
        }}
        ref={scroller}
      >
        <div
          className={cn(
            "flex min-h-full shrink-0 flex-col justify-end",
            footer ? null : "pb-1"
          )}
          ref={content}
        >
          {loading ? (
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
          )}
          {items.map((item, index) => (
            <MessageStreamRow
              channel={channel}
              continued={continues(items[index + 1])}
              conversation={conversation}
              item={item}
              key={item.key}
              outgoing={
                item.kind === "message"
                  ? pending.get(item.message.id)
                  : undefined
              }
            />
          ))}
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
