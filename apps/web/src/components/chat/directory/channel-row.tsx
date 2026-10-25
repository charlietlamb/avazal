import type { DirectoryChannel } from "@avazal/schema/chat-channels-api";
import { cn } from "@avazal/ui/lib/utils";
import { ArchiveIcon, SmallCheckIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";

const ACTION =
  "relative z-10 flex h-6.5 items-center rounded-sm font-medium text-xs leading-5";

const describe = ({ conversation, joined, memberCount }: DirectoryChannel) =>
  [
    joined && !conversation.archived ? "Joined" : null,
    memberCount === 1 ? "1 member" : `${memberCount} members`,
    conversation.shared === "none" ? null : "Shared",
    conversation.purpose === "" ? null : conversation.purpose,
  ]
    .filter((part) => part !== null)
    .join(" · ");

function RowAction({
  channel,
  joining,
  onJoin,
}: {
  readonly channel: DirectoryChannel;
  readonly joining: boolean;
  readonly onJoin: () => void;
}) {
  if (channel.conversation.archived) {
    return <span className={cn(ACTION, "px-2.5 text-ink-muted")}>View</span>;
  }
  if (channel.joined) {
    return (
      <span className={cn(ACTION, "gap-1.25 px-2.5 text-ink-muted")}>
        <SmallCheckIcon className="size-2.75" />
        Joined
      </span>
    );
  }
  return (
    <button
      className={cn(
        ACTION,
        "px-3 text-ink shadow-line outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50"
      )}
      disabled={joining}
      onClick={onJoin}
      type="button"
    >
      Join
    </button>
  );
}

export function ChannelRow({
  channel,
  joining,
  onJoin,
}: {
  readonly channel: DirectoryChannel;
  readonly joining: boolean;
  readonly onJoin: () => void;
}) {
  const { conversation } = channel;
  return (
    <li className="group relative flex h-14 shrink-0 items-center gap-3 rounded-md border-border-subtle border-b px-3 last:border-b-0 hover:bg-alpha-4">
      <span className="flex w-4 shrink-0 justify-center text-icon">
        {conversation.archived ? (
          <ArchiveIcon className="size-3.5 text-ink-faint" />
        ) : (
          <ConversationIcon className="size-3.5" conversation={conversation} />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <ChatLink
            className={cn(
              "truncate font-medium text-label outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring/30",
              conversation.archived ? "text-ink-muted" : "text-ink"
            )}
            to={{
              kind: "conversation",
              conversationId: conversation.id,
              threadId: null,
            }}
          >
            {conversation.name}
          </ChatLink>
          {conversation.archived ? (
            <span className="flex h-4 shrink-0 items-center rounded-tile bg-chip px-1.25 text-2xs text-ink-muted">
              Archived
            </span>
          ) : (
            <span className="hidden shrink-0 text-ink-muted text-xs group-hover:inline">
              View channel
            </span>
          )}
        </span>
        <span className="truncate text-ink-faint text-xs">
          {describe(channel)}
        </span>
      </span>
      <span className="flex w-21 shrink-0 justify-end">
        <RowAction channel={channel} joining={joining} onJoin={onJoin} />
      </span>
    </li>
  );
}
