import type { DirectoryChannel } from "@avazal/schema/chat-channels-api";
import { List } from "@avazal/ui/components/list";
import { pillClass } from "@avazal/ui/lib/pill";
import { plural } from "@avazal/ui/lib/plural";
import { cn } from "@avazal/ui/lib/utils";
import { ArchiveIcon, SmallCheckIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";

const ACTION = "flex h-6 items-center rounded-sm font-medium text-xs leading-5";

const REVEAL_ON_ROW =
  "invisible group-hover/row:visible group-has-[[data-row-link]:focus-visible]/row:visible";

const describe = ({ conversation, joined, memberCount }: DirectoryChannel) =>
  [
    joined && !conversation.archived ? "Joined" : null,
    plural(memberCount, "member"),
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
      className={pillClass({ variant: "action" }, cn(ACTION, "px-3"))}
      disabled={joining}
      onClick={onJoin}
      type="button"
    >
      Join
    </button>
  );
}

function ChannelName({ channel }: { readonly channel: DirectoryChannel }) {
  const { conversation } = channel;
  if (conversation.archived) {
    return (
      <List.Lane className="w-50">
        <span className="truncate font-medium text-ink-muted text-label leading-5">
          {conversation.name}
        </span>
        <span className="flex h-4 shrink-0 items-center rounded-tile bg-chip px-1.25 text-2xs text-ink-muted">
          Archived
        </span>
      </List.Lane>
    );
  }
  return (
    <List.Lane className="w-50 gap-2">
      <span className="truncate font-medium text-ink text-label leading-5">
        {conversation.name}
      </span>
      <span
        className={cn(
          "shrink-0 text-ink-muted text-xs leading-4",
          REVEAL_ON_ROW
        )}
      >
        View channel
      </span>
    </List.Lane>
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
    <List.Row className="gap-3">
      <List.RowLink
        aria-label={`Open ${conversation.name}`}
        render={
          <ChatLink
            to={{
              kind: "conversation",
              conversationId: conversation.id,
              threadId: null,
            }}
          />
        }
      />
      <span className="flex w-4 shrink-0 justify-center text-icon">
        {conversation.archived ? (
          <ArchiveIcon className="size-3.5 text-ink-faint" />
        ) : (
          <ConversationIcon className="size-3.5" conversation={conversation} />
        )}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <ChannelName channel={channel} />
        <List.Text className="text-ink-faint text-xs leading-4">
          {describe(channel)}
        </List.Text>
      </span>
      <List.Actions className="w-21" reveal="always">
        <RowAction channel={channel} joining={joining} onJoin={onJoin} />
      </List.Actions>
    </List.Row>
  );
}
