import type { Conversation, ReadCursor } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PendingEntries } from "@/chat/composer/outbox/use-pending-messages";
import type { OlderMessages } from "@/chat/messages/history/use-older-messages";
import { messagesThrough } from "@/chat/messages/message-order";
import type { StreamItem } from "@/chat/messages/stream-items";
import { useReadingColumn } from "@/chat/view/chat-display";
import {
  useMessageActions,
  useMessageUi,
} from "@/components/chat/message/message-actions-context";
import { MessageLoading } from "@/components/chat/message/message-loading";
import { MessageSignalsProvider } from "@/components/chat/message/message-signals";
import { EphemeralMessages } from "@/components/chat/stream/ephemeral/ephemeral-messages";
import { HistoryEdge } from "@/components/chat/stream/lines/history-edge";
import { MessageStreamRow } from "@/components/chat/stream/message-stream-row";
import { JumpToUnread } from "@/components/chat/stream/reading/jump-to-unread";
import { useAutoRead } from "@/components/chat/stream/reading/use-auto-read";
import { useKeptJump } from "@/components/chat/stream/reading/use-kept-jump";
import { useReadLine } from "@/components/chat/stream/reading/use-read-line";
import { useReadingReady } from "@/components/chat/stream/reading/use-reading-ready";
import { useReadingSession } from "@/components/chat/stream/reading/use-reading-session";
import { useUnreadLine } from "@/components/chat/stream/reading/use-unread-line";
import { useWatchedArrivals } from "@/components/chat/stream/reading/use-watched-arrivals";
import { StreamFooter } from "@/components/chat/stream/stream-footer";
import { channelStreamKey } from "@/components/chat/stream/stream-scroll-position";
import { useMessageKeys } from "@/components/chat/stream/use-message-keys";
import { useStickToBottom } from "@/components/chat/stream/use-stick-to-bottom";
import { useStreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";
import { VirtualRows } from "@/components/chat/stream/virtual-rows";
import { userPresent } from "@/lib/desktop/user-presence";
import { whenIdle } from "@/lib/when-idle";

const continues = (next: StreamItem | undefined) =>
  next?.kind === "message" && next.grouped;

const targetIndex = (
  items: readonly StreamItem[],
  targetMessage: string | undefined
) => {
  if (targetMessage === undefined) {
    return;
  }
  const index = items.findIndex(
    (item) => item.kind === "message" && item.message.id === targetMessage
  );
  return index === -1 ? undefined : index;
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
  loading = false,
  messageKeys = false,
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
  readonly loading?: boolean;
  readonly messageKeys?: boolean;
  readonly older: OlderMessages;
  readonly pending?: PendingEntries;
  readonly provider: string | null;
}) {
  const channel = channelName(conversation);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const readingColumn = useReadingColumn();
  const [atBottom, setAtBottom] = useState(true);
  const reading = useReadingSession(conversation.id);
  const readingReady = useReadingReady(conversation, targetMessage);
  const messageActions = useMessageActions();
  const heldUnread = useMessageUi(
    messageActions?.store,
    (ui) => ui.held === conversation.id,
    false
  );
  const items = useReadLine({
    preserve: reading.started && !heldUnread,
    conversationId: conversation.id,
    items: useWatchedArrivals({
      atBottom,
      conversationId: conversation.id,
      heldUnread,
      items: arrived,
      loading,
    }),
  });
  const keys = useMemo(() => items.map((item) => item.key), [items]);
  const stream = useStreamVirtualizer({
    anchorTo: "end",
    keys,
    scroller,
  });
  useMessageKeys({
    enabled: messageKeys,
    items,
    scroller,
    virtualizer: stream.virtualizer,
  });
  const target = targetIndex(items, targetMessage);
  const stick = useStickToBottom({
    content,
    loading,
    onBottomChange: setAtBottom,
    onNearTop: hasOlder ? older.load : undefined,
    resetKey: channelStreamKey(conversation.id, targetMessage),
    scroller,
    sent: [...pending.keys()].at(-1),
    tab: conversation.id,
    target,
    virtualizer: stream.virtualizer,
  });
  const line = useUnreadLine({
    enabled: readingReady,
    atBottom,
    conversationId: conversation.id,
    items,
    landOnLine: readingReady && !loading && targetMessage === undefined,
    onReadStart: reading.startReading,
    pinned: stick.pinned,
    release: stick.release,
    virtualizer: stream.virtualizer,
  });
  const jump = useKeptJump(conversation.id, line.jumpable);
  useAutoRead({
    conversationId: conversation.id,
    cursor: autoRead.cursor,
    onReadStart: reading.startReading,
    enabled:
      readingReady &&
      autoRead.enabled &&
      (line.caughtUp || line.seenThrough !== null),
    messages: line.caughtUp
      ? autoRead.messages
      : messagesThrough(autoRead.messages, line.seenThrough),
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
    const timer = setInterval(() => {
      if (userPresent()) {
        recheckOlder();
      }
    }, BACKFILL_RECHECK_MS);
    return () => clearInterval(timer);
  }, [backfilling]);
  return (
    <MessageSignalsProvider conversation={conversation}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          className={cn(
            "data-thumb-held:skeleton-rows flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]",
            readingColumn && "layout-centre"
          )}
          onScroll={() => {
            stick.onScroll();
            line.track();
          }}
          ref={scroller}
        >
          {jump === null ? null : (
            <JumpToUnread
              count={jump.count}
              hidden={line.jumpable === null}
              onJump={line.jump}
              onMarkRead={line.markRead}
              since={jump.since}
            />
          )}
          <div
            className={cn(
              "flex min-h-full shrink-0 flex-col justify-end",
              footer ? "pb-5" : "pb-1",
              readingColumn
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
            <EphemeralMessages
              conversation={conversation}
              threadRootId={null}
            />
          </div>
        </div>
        {footer ? (
          <StreamFooter className={readingColumn ?? undefined} reserveScrollbar>
            {footer}
          </StreamFooter>
        ) : null}
      </div>
    </MessageSignalsProvider>
  );
}
