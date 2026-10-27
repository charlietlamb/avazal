import type { DirectoryChannel } from "@avazal/schema/chat-channels-api";
import { CommandItem, CommandShortcut } from "@avazal/ui/components/ui/command";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { ArchiveIcon, CheckIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import {
  COMMAND_ROW,
  COMMAND_ROW_HINT,
  SELECTED_NAME,
} from "@/components/shell/command-menu-styles";

const SELECTED_ICON =
  "size-3.5 text-icon group-data-[selected=true]/command-item:text-ink-secondary";

function JoinChip() {
  return (
    <span className="hidden h-6 items-center gap-1.5 rounded-sm bg-chip pr-1.5 pl-2 font-medium text-ink text-xs leading-4 group-data-[selected=true]/command-item:flex">
      Join
      <Kbd>↵</Kbd>
    </span>
  );
}

function Trailing({ channel }: { readonly channel: DirectoryChannel }) {
  if (channel.conversation.archived) {
    return null;
  }
  if (channel.joined) {
    return (
      <span className="flex size-4.5 items-center justify-center">
        <CheckIcon className="size-3 text-icon" />
      </span>
    );
  }
  return <JoinChip />;
}

export function BrowseChannelRow({
  channel,
  onSelect,
}: {
  readonly channel: DirectoryChannel;
  readonly onSelect: () => void;
}) {
  const { conversation, memberCount } = channel;
  const { archived } = conversation;
  return (
    <CommandItem
      className={cn(COMMAND_ROW, "pr-1.5")}
      data-design="browse-channel-row"
      onSelect={onSelect}
      value={conversation.id}
    >
      <span className="flex size-4 shrink-0 items-center justify-center">
        {archived ? (
          <ArchiveIcon className="size-3.5 text-ink-subtle" />
        ) : (
          <ConversationIcon
            className={SELECTED_ICON}
            conversation={conversation}
          />
        )}
      </span>
      <span
        className={cn(
          "min-w-0 max-w-1/2 shrink-0 truncate",
          archived ? "text-ink-faint" : SELECTED_NAME
        )}
      >
        {conversation.name}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-label leading-5",
          archived ? "text-ink-subtle" : "text-ink-faint"
        )}
      >
        {archived ? "Read only" : conversation.purpose}
      </span>
      {archived ? null : (
        <span className={cn(COMMAND_ROW_HINT, "tabular-nums")}>
          {memberCount}
        </span>
      )}
      <CommandShortcut className="ml-0 flex w-16 justify-end">
        <Trailing channel={channel} />
      </CommandShortcut>
    </CommandItem>
  );
}
