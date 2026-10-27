import type { ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { useSearch } from "@tanstack/react-router";
import { memo, type ReactNode } from "react";
import { firstButtons } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import {
  conversationWithId,
  type Speaker,
  speakerOf,
} from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import { gutterClock } from "@/chat/chat-time";
import {
  isTarget,
  type MessagePlace,
  type MessageTarget,
} from "@/chat/message-ui-store";
import { isOwnApp } from "@/components/chat/block-actions";
import { BroadcastLine } from "@/components/chat/broadcast-line";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { TrashIcon } from "@/components/chat/chat-icons";
import { EditingComposer } from "@/components/chat/composer/editing-composer";
import { MemberLink } from "@/components/chat/member-link";
import {
  CurrentMessage,
  useCurrentMessage,
  useMessageActions,
  useMessageBar,
} from "@/components/chat/message-actions-context";
import {
  editedInHeader,
  hasAppBlocks,
  MessageBody,
} from "@/components/chat/message-body";
import { MessageHeader } from "@/components/chat/message-header";
import { MessageHoverBar } from "@/components/chat/message-hover-bar";
import { ThreadSummary } from "@/components/chat/thread-summary";

const INSET = {
  stream: "px-6 py-1.5",
  root: "px-5 pt-3 pb-2.5",
  reply: "px-5 pt-2 pb-0.5",
  card: "px-4 py-1.5",
  cardRoot: "px-4 pt-3 pb-1.5",
} as const;

const COMPACT_STREAM = "px-6 py-0.5";

export interface StreamRun {
  readonly compact: boolean;
  readonly continued: boolean;
  readonly grouped: boolean;
}

export const messageInsetClass = (inset: MessageInset, run: StreamRun) => {
  if (inset !== "stream") {
    return INSET[inset];
  }
  if (run.compact) {
    return COMPACT_STREAM;
  }
  return cn(
    "px-6",
    run.grouped ? "pt-0.5" : "pt-1.5",
    run.continued ? "pb-0.5" : "pb-1.5"
  );
};

export type MessageInset = keyof typeof INSET;

const PLACE: Record<MessageInset, MessagePlace | null> = {
  stream: "stream",
  root: "thread",
  reply: "thread",
  card: null,
  cardRoot: null,
};

function DeletedMessage({
  inset,
  message,
}: {
  readonly inset: MessageInset;
  readonly message: ChatMessage;
}) {
  return (
    <div className={cn("flex gap-2.5", INSET[inset])}>
      <span className="flex h-5 shrink-0 items-center justify-center text-ink-subtle">
        <span className={cn("flex justify-center", avatarWidth(inset))}>
          <TrashIcon />
        </span>
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-ink-subtle text-label">This message was deleted.</p>
        <ThreadSummary message={message} />
      </div>
    </div>
  );
}

const isCard = (inset: MessageInset) =>
  inset === "card" || inset === "cardRoot";

const avatarSize = (inset: MessageInset) => (isCard(inset) ? "sm" : "md");

const avatarWidth = (inset: MessageInset) => (isCard(inset) ? "w-5" : "w-9");

const hasExtras = (message: ChatMessage) =>
  message.files.length > 0 ||
  message.attachments.length > 0 ||
  message.reactions.length > 0 ||
  (message.thread?.replyCount ?? 0) > 0;

export const MessageItem = memo(function MessageItem({
  continued = false,
  grouped = false,
  inset = "stream",
  message,
  quiet = false,
  showThread = true,
}: {
  readonly continued?: boolean;
  readonly grouped?: boolean;
  readonly inset?: MessageInset;
  readonly message: ChatMessage;
  readonly quiet?: boolean;
  readonly showThread?: boolean;
}) {
  const compact = useChatDisplay().density === "compact";
  const followUp = grouped && inset === "stream";
  const run = { compact, continued, grouped: followUp };
  if (message.deletedAt !== null) {
    return <DeletedMessage inset={inset} message={message} />;
  }
  const place = PLACE[inset];
  const content = (
    <MessageContent
      grouped={followUp}
      inset={inset}
      message={message}
      quiet={quiet}
      showThread={showThread}
    />
  );
  return place === null ? (
    <article
      className={articleClass(inset, message, run)}
      data-message={message.id}
    >
      {content}
    </article>
  ) : (
    <ActionableMessage inset={inset} run={run} target={{ message, place }}>
      {content}
    </ActionableMessage>
  );
});

const articleClass = (
  inset: MessageInset,
  message: ChatMessage,
  run: StreamRun
) =>
  cn(
    "group/message relative flex gap-2.5",
    messageInsetClass(inset, run),
    hasAppBlocks(message) && inset === "stream" && !run.grouped && "py-2"
  );

function ActionableMessage({
  children,
  inset,
  run,
  target,
}: {
  readonly children: ReactNode;
  readonly inset: MessageInset;
  readonly run: StreamRun;
  readonly target: MessageTarget;
}) {
  const value = useMessageActions();
  const { bar, editing, key } = useMessageBar(target);
  const thread = target.message.thread;
  const threadOpen = useSearch({
    strict: false,
    select: (search) =>
      target.place === "stream" &&
      thread !== null &&
      !thread.broadcast &&
      search.thread === thread.rootId,
  });
  const trackHover = (node: HTMLElement | null) => {
    const store = value?.store;
    if (node === null || store === undefined) {
      return;
    }
    const enter = () => store.set({ hovered: target });
    const leave = () => {
      if (isTarget(store.get().hovered, key)) {
        store.set({ hovered: null });
      }
    };
    node.addEventListener("mouseenter", enter);
    node.addEventListener("focusin", enter);
    node.addEventListener("mouseleave", leave);
    return () => {
      node.removeEventListener("mouseenter", enter);
      node.removeEventListener("focusin", enter);
      node.removeEventListener("mouseleave", leave);
    };
  };
  return (
    <CurrentMessage value={target}>
      <article
        className={cn(
          articleClass(inset, target.message, run),
          (bar !== "hidden" || editing || threadOpen) && "bg-fill-card"
        )}
        data-message={target.message.id}
        ref={trackHover}
      >
        {children}
        {bar === "hidden" ? null : <MessageHoverBar target={target} />}
      </article>
    </CurrentMessage>
  );
}

function AuthorAvatar({
  inset,
  message,
  speaker,
}: {
  readonly inset: MessageInset;
  readonly message: ChatMessage;
  readonly speaker: Speaker;
}) {
  if (message.author._tag !== "Member") {
    return <ChatAvatar size={avatarSize(inset)} speaker={speaker} />;
  }
  return (
    <MemberLink
      className="h-fit shrink-0 rounded-md"
      label={`Open ${speaker.name}'s profile`}
      memberId={message.author.memberId}
    >
      <ChatAvatar size={avatarSize(inset)} speaker={speaker} />
    </MemberLink>
  );
}

function GutterTime({
  inset,
  message,
}: {
  readonly inset: MessageInset;
  readonly message: ChatMessage;
}) {
  return (
    <span
      className={cn(
        "flex h-5.5 shrink-0 items-center justify-end",
        avatarWidth(inset)
      )}
    >
      <time
        className="invisible w-max text-3xs text-ink-subtle tabular-nums leading-3 group-focus-within/message:visible group-hover/message:visible"
        dateTime={message.sentAt.toISOString()}
      >
        {gutterClock(message.sentAt)}
      </time>
    </span>
  );
}

function MessageContent({
  grouped,
  inset,
  message,
  quiet,
  showThread,
}: {
  readonly grouped: boolean;
  readonly inset: MessageInset;
  readonly message: ChatMessage;
  readonly quiet: boolean;
  readonly showThread: boolean;
}) {
  const { conversations, members, ownAppId } = useChatDirectory();
  const conversation = conversationWithId(
    conversations,
    message.conversationId
  );
  const target = useCurrentMessage();
  const value = useMessageActions();
  const { editing } = useMessageBar(target);
  const speaker = speakerOf(message.author, members);
  const blocks = hasAppBlocks(message);
  const stopEditing = () => value?.store.set({ editing: null });
  return (
    <>
      {grouped ? (
        <GutterTime inset={inset} message={message} />
      ) : (
        <AuthorAvatar inset={inset} message={message} speaker={speaker} />
      )}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          hasExtras(message) || editing ? "gap-1" : "gap-0.5"
        )}
      >
        {grouped ? null : (
          <MessageHeader
            edited={editedInHeader(message)}
            linksOut={
              blocks &&
              !isOwnApp(message, ownAppId) &&
              firstButtons(appBlocksOf(message)) !== null
            }
            message={message}
            speaker={speaker}
            withDay={isCard(inset)}
          />
        )}
        {message.thread?.broadcast ? <BroadcastLine message={message} /> : null}
        {editing && value !== null && conversation !== undefined ? (
          <EditingComposer
            conversation={conversation}
            initial={message.content}
            messageId={message.id}
            onCancel={stopEditing}
            onSave={(content) => {
              value.actions.edit(message, content);
              stopEditing();
            }}
          />
        ) : (
          <MessageBody message={message} quiet={quiet} />
        )}
        {showThread ? <ThreadSummary message={message} /> : null}
      </div>
    </>
  );
}
