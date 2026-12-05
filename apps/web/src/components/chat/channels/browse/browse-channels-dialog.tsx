import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { CommandPalette } from "@avazal/ui/components/command-palette/command-palette";
import type { CommandPaletteHint } from "@avazal/ui/components/command-palette/command-palette-footer";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import { CommandDialog } from "@avazal/ui/components/ui/dialog/command-dialog";
import {
  PALETTE_GROUP,
  PALETTE_HINT,
  PALETTE_PANEL,
  SCRIM_BACKDROP,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useState } from "react";
import { restoreChannelDialogFocus } from "@/chat/channels/channel-dialogs";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { useChannelDirectory } from "@/chat/directory/use-directory-data";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import { BrowseChannelRow } from "@/components/chat/channels/browse/browse-channel-row";
import { BrowseCreateChannelButton } from "@/components/chat/channels/browse/browse-create-channel-button";
import { useJoinChannel } from "@/components/chat/directory/channels/use-join-channel";
import { useServiceName } from "@/components/chat/shell/chat-context";

const HINTS: readonly CommandPaletteHint[] = [
  { keys: "up down", label: "Move" },
  { keys: "enter", label: "Open" },
  { keys: "mod+enter", label: "Join" },
];

interface ChannelGroup {
  readonly channels: readonly DirectoryChannel[];
  readonly heading: string;
}

const groupsOf = (
  channels: readonly DirectoryChannel[]
): readonly ChannelGroup[] =>
  [
    {
      heading: "Not joined",
      channels: channels.filter(
        ({ conversation, joined }) => !(joined || conversation.archived)
      ),
    },
    {
      heading: "Joined",
      channels: channels.filter(
        ({ conversation, joined }) => joined && !conversation.archived
      ),
    },
    {
      heading: "Archived",
      channels: channels.filter(({ conversation }) => conversation.archived),
    },
  ].filter((group) => group.channels.length > 0);

const joinable = ({ conversation, joined }: DirectoryChannel) =>
  !(joined || conversation.archived);

export function BrowseChannelsDialog({
  onClose,
  workspaceId,
}: {
  readonly onClose: () => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const service = useServiceName();
  const navigate = useChatNavigate();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const directory = useChannelDirectory(query, workspaceId);
  const join = useJoinChannel("inline");
  const open = (conversationId: ConversationId) => {
    onClose();
    navigate(conversationSearch(conversationId));
  };
  const joinAndOpen = (conversationId: ConversationId) =>
    join.mutate(conversationId, { onSuccess: () => open(conversationId) });
  const channels = directory.data?.channels ?? [];
  const publicCount = channels.filter(
    (channel) => channel.conversation.kind === "channel"
  ).length;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const highlighted = channels.find(
      (channel) => channel.conversation.id === selected
    );
    if (
      event.key === "Enter" &&
      event.metaKey &&
      highlighted !== undefined &&
      joinable(highlighted)
    ) {
      event.preventDefault();
      joinAndOpen(highlighted.conversation.id);
    }
  };
  return (
    <CommandDialog
      className={cn(PALETTE_PANEL, "w-140 sm:max-w-140", SCRIM_BACKDROP)}
      finalFocus={restoreChannelDialogFocus}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      title="Browse channels"
    >
      <Command
        className="rounded-none bg-transparent p-0"
        data-design="browse-channels"
        loop
        onKeyDown={onKeyDown}
        onValueChange={setSelected}
        shouldFilter={false}
        value={selected}
      >
        <CommandInput
          aria-label="Search channels"
          icon={
            <CommandPalette.SearchIcon className="size-4 shrink-0 text-ink-faint" />
          }
          onValueChange={setQuery}
          placeholder="Browse channels"
          trailing={
            <>
              <span className={PALETTE_HINT}>
                {directory.data === undefined ? "" : `${publicCount} public`}
              </span>
              <Kbd>esc</Kbd>
            </>
          }
          value={query}
        />
        <CommandList className="max-h-105 scroll-py-1.5 p-1.5">
          {join.isError ? (
            <p className="px-2.5 pt-2 text-destructive text-xs leading-4">
              {failureReason(join.error, service)}
            </p>
          ) : null}
          {directory.data !== undefined && channels.length === 0 ? (
            <EmptyState variant="sidebar">
              <EmptyState.Title>No results</EmptyState.Title>
            </EmptyState>
          ) : null}
          {groupsOf(channels).map((group) => (
            <CommandGroup
              className={PALETTE_GROUP}
              heading={group.heading}
              key={group.heading}
            >
              {group.channels.map((channel) => (
                <BrowseChannelRow
                  channel={channel}
                  joining={
                    join.isPending && join.variables === channel.conversation.id
                  }
                  key={channel.conversation.id}
                  onJoin={() => joinAndOpen(channel.conversation.id)}
                  onSelect={() => {
                    if (!joinable(channel)) {
                      open(channel.conversation.id);
                    }
                  }}
                />
              ))}
            </CommandGroup>
          ))}
        </CommandList>
        <CommandPalette.Footer
          action={<BrowseCreateChannelButton />}
          hints={HINTS}
        />
      </Command>
    </CommandDialog>
  );
}
