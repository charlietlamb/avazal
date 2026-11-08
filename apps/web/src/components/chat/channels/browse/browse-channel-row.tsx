import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import {
  CommandItem,
  CommandShortcut,
} from "@avazal/ui/components/ui/dialog/command";
import {
  PALETTE_HINT,
  PALETTE_ITEM,
  PALETTE_SELECTED_NAME,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Trailing } from "@/components/chat/channels/browse/browse-channel-trailing";
import { ArchiveIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";

const SELECTED_ICON =
  "size-3.5 text-icon group-data-[selected=true]/command-item:text-ink-secondary";

export function BrowseChannelRow({
  channel,
  joining,
  onJoin,
  onSelect,
}: {
  readonly channel: DirectoryChannel;
  readonly joining: boolean;
  readonly onJoin: () => void;
  readonly onSelect: () => void;
}) {
  const { conversation, memberCount } = channel;
  const { archived } = conversation;
  return (
    <CommandItem
      className={cn(PALETTE_ITEM, "pr-1.5")}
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
          archived ? "text-ink-faint" : PALETTE_SELECTED_NAME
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
        <span className={cn(PALETTE_HINT, "tabular-nums")}>{memberCount}</span>
      )}
      <CommandShortcut className="ml-0 flex w-16 justify-end">
        <Trailing channel={channel} joining={joining} onJoin={onJoin} />
      </CommandShortcut>
    </CommandItem>
  );
}
