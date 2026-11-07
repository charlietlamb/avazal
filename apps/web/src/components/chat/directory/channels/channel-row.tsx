import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import { List } from "@avazal/ui/components/list/list";
import { plural } from "@avazal/ui/lib/text/plural";
import { ArchiveIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { ChannelName } from "@/components/chat/directory/channels/channel-name";
import { RowAction } from "@/components/chat/directory/channels/channel-row-action";

const describe = ({ conversation, joined, memberCount }: DirectoryChannel) =>
  [
    joined && !conversation.archived ? "Joined" : null,
    plural(memberCount, "member"),
    conversation.shared === "none" ? null : "Shared",
    conversation.purpose === "" ? null : conversation.purpose,
  ]
    .filter((part) => part !== null)
    .join(" · ");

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
