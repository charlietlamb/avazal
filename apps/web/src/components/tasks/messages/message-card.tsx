import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { clock12, dayLabel } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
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

const CARD =
  "flex w-full min-w-0 flex-col gap-2 rounded-lg border border-border px-3 py-2.5 text-left";

const BAR = "h-2.5 rounded-tile bg-chip";

const KEEP_TOGETHER = (text: string) => text.replaceAll(" ", "\u00a0");

function CardHead({
  avatar,
  meta,
  name,
}: {
  readonly avatar: ReactNode;
  readonly meta: ReactNode;
  readonly name: ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {avatar}
      <span className="flex min-w-0 flex-col gap-0.5">
        {name}
        {meta}
      </span>
    </span>
  );
}

/* Same box as the card, so the read landing doesn't move anything. */
function CardSkeleton() {
  return (
    <span aria-hidden className={CARD} data-design="todo-message-card">
      <CardHead
        avatar={<span className="size-8 shrink-0 rounded-md bg-chip" />}
        meta={<span className={cn(BAR, "my-0.75 w-36")} />}
        name={<span className={cn(BAR, "my-0.75 w-20")} />}
      />
      <span className="flex flex-col gap-2.5 py-1.25">
        <span className={cn(BAR, "w-11/12")} />
        <span className={cn(BAR, "w-3/5")} />
      </span>
    </span>
  );
}

function CardBody({
  conversation,
  thread,
}: {
  readonly conversation: Conversation;
  readonly thread: ThreadPage;
}) {
  const { members, now } = useChatDirectory();
  const message = thread.root;
  const speaker = speakerOf(message.author, members);
  return (
    <>
      <CardHead
        avatar={<ChatAvatar size="message" speaker={speaker} />}
        meta={
          <span className="text-ink-faint text-xs leading-4">
            {`# ${conversation.name ?? "channel"} | ${dayLabel(message.sentAt, now)} ${KEEP_TOGETHER(`at ${clock12(message.sentAt)}`)}`}
          </span>
        }
        name={
          <span className="truncate font-semibold text-ink text-label leading-4.5">
            {speaker.name}
          </span>
        }
      />
      <RichTextView
        className="text-label leading-5 [overflow-wrap:anywhere]"
        content={message.content}
      />
    </>
  );
}

/* The pane shows the linked message as Slack unfurls it; until it's read, or when it can't be, the pill stays. */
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
    <span
      className={cn(CARD, "relative has-[button:hover]:bg-alpha-4")}
      data-design="todo-message-card"
    >
      <button
        aria-label="Go to message"
        className="absolute inset-0 rounded-lg outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted"
        onClick={(event: MouseEvent) => onOpen(event.metaKey || event.ctrlKey)}
        type="button"
      />
      <span className="pointer-events-none relative flex min-w-0 flex-col gap-2">
        <CardBody conversation={conversation} thread={thread.data} />
      </span>
    </span>
  );
}
