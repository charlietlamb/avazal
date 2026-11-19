import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { skipToken, useQuery } from "@tanstack/react-query";
import type { MouseEvent, ReactNode } from "react";
import { chatKeys } from "@/chat/data/chat-keys";
import { repliesQuery } from "@/chat/data/chat-queries";
import { speakerOf } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { RichTextView } from "@/components/chat/rich-text";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useLinkedMessage } from "@/components/tasks/messages/use-linked-message";
import { desktop } from "@/lib/desktop/desktop";
import { importLinkedMessage } from "@/tasks/links/linked-import";

const CARD = "flex w-full min-w-0 flex-col gap-2 text-left";

const BAR = "h-2.5 rounded-tile bg-chip";

/* Same box as the card, so the read landing doesn't move anything. */
function CardSkeleton() {
  return (
    <span aria-hidden className={CARD} data-design="todo-message-card">
      <span className="flex h-5 items-center text-ink-muted text-xs">
        Message
      </span>
      <span className="flex gap-2.5">
        <span className="size-6 shrink-0 rounded-tile bg-chip" />
        <span className="flex min-h-10 flex-1 flex-col gap-2 pt-1">
          <span className={cn(BAR, "w-20")} />
          <span className={cn(BAR, "w-3/5")} />
        </span>
      </span>
    </span>
  );
}

function CardBody({ thread }: { readonly thread: ThreadPage }) {
  const { members } = useChatDirectory();
  const message = thread.root;
  const speaker = speakerOf(message.author, members);
  return (
    <div className="flex items-start gap-2.5">
      <ChatAvatar size="comment" speaker={speaker} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex h-5 items-center gap-2">
          <span className="truncate font-medium text-ink text-xs">
            {speaker.name}
          </span>
          <time
            className="shrink-0 text-2xs text-ink-muted"
            dateTime={message.sentAt.toISOString()}
          >
            {clock12(message.sentAt)}
          </time>
        </span>
        <RichTextView
          className="text-label leading-5 [overflow-wrap:anywhere]"
          content={message.content}
        />
      </div>
    </div>
  );
}

export function MessageCard({
  fallback,
  onOpen,
  refValue,
}: {
  readonly fallback: ReactNode;
  readonly onOpen: (newTab: boolean) => void;
  readonly refValue: TaskRef;
}) {
  const { workspaceId } = useChatDirectory();
  const { conversation, messageId } = useLinkedMessage(refValue);
  const thread = useQuery({
    ...repliesQuery(workspaceId, conversation?.id ?? null, messageId),
    enabled: conversation !== undefined && messageId !== null,
    retry: false,
  });
  const importable =
    thread.isError && desktop !== null && conversation !== undefined;
  const imported = useQuery({
    queryKey: chatKeys.threadImport(
      conversation?.externalId ?? null,
      messageId
    ),
    queryFn:
      importable && messageId !== null
        ? async () => {
            await importLinkedMessage(conversation, messageId);
            await thread.refetch();
            return true;
          }
        : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  if (conversation === undefined || messageId === null) {
    return fallback;
  }
  if (thread.data === undefined) {
    return thread.isError && !(importable && imported.data === undefined) ? (
      fallback
    ) : (
      <CardSkeleton />
    );
  }
  return (
    <div className={CARD} data-design="todo-message-card">
      <span className="flex h-5 items-center justify-between gap-2 text-ink-muted text-xs">
        <span>Message</span>
        <button
          aria-label="Go to message"
          className="flex min-w-0 items-center gap-1 rounded-sm outline-none hover:text-ink focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
          onClick={(event: MouseEvent) =>
            onOpen(event.metaKey || event.ctrlKey)
          }
          type="button"
        >
          <span className="truncate">{`# ${conversation.name ?? "channel"}`}</span>
          <ArrowUpRightIcon aria-hidden className="size-3 shrink-0" />
        </button>
      </span>
      <CardBody thread={thread.data} />
    </div>
  );
}
