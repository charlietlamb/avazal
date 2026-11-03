import type { DirectoryChannel } from "@avazal/schema/chat-channels-api";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandList,
} from "@avazal/ui/components/ui/command";
import { CommandDialog } from "@avazal/ui/components/ui/command-dialog";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import {
  PALETTE_GROUP,
  PALETTE_HINT,
  PALETTE_PANEL,
  SCRIM_BACKDROP,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type KeyboardEvent, useState } from "react";
import {
  openChannelDialog,
  restoreChannelDialogFocus,
} from "@/chat/channel-dialogs";
import { patchChatSearch } from "@/chat/chat-view";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import {
  channelDirectoryQuery,
  channelsMatching,
} from "@/chat/directory-queries";
import { useChannelActions } from "@/chat/use-channel-actions";
import { BrowseChannelRow } from "@/components/chat/channels/browse-channel-row";
import { PlusIcon } from "@/components/chat/channels/channel-icons";
import { useChatDirectory } from "@/components/chat/chat-context";
import { CommandMenuFooter } from "@/components/shell/command-menu-footer";
import { MenuSearchGlyph } from "@/components/shell/command-menu-glyphs";

const HINTS: readonly string[] = ["↑↓ to move", "↵ to open", "⌘↵ to join"];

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

function CreateChannelButton() {
  return (
    <button
      className={cn(
        "flex h-6.5 items-center gap-1.5 rounded-sm px-2 font-medium text-ink-secondary text-xs leading-4 outline-none hover:bg-alpha-4",
        FOCUS_RING
      )}
      onClick={() => openChannelDialog({ kind: "create" })}
      type="button"
    >
      <PlusIcon className="size-3" />
      Create channel
    </button>
  );
}

export function BrowseChannelsDialog({
  onClose,
  workspaceId,
}: {
  readonly onClose: () => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { capabilities } = useChatDirectory();
  const backend = useDirectoryBackend();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const directory = useQuery({
    ...channelDirectoryQuery(backend, workspaceId),
    select: channelsMatching(query),
  });
  const { act } = useChannelActions(workspaceId);
  const open = (conversationId: ConversationId) => {
    onClose();
    navigate({
      to: ".",
      search: patchChatSearch({
        kind: "conversation",
        conversationId,
        threadId: null,
      }),
    }).catch(() => undefined);
  };
  const join = useMutation({
    mutationFn: (conversationId: ConversationId) =>
      act({ conversationId, action: "join" }).then(() => conversationId),
    onSuccess: open,
  });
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
      join.mutate(highlighted.conversation.id);
    }
  };
  return (
    <CommandDialog
      className={cn(PALETTE_PANEL, "w-140 sm:max-w-140", SCRIM_BACKDROP)}
      description="Find a channel to join or open"
      finalFocus={restoreChannelDialogFocus}
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open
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
          icon={<MenuSearchGlyph className="size-4 shrink-0 text-ink-faint" />}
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
              {failureReason(
                join.error,
                capabilities?.linkOut?.label ?? "The chat service"
              )}
            </p>
          ) : null}
          {directory.data !== undefined && channels.length === 0 ? (
            <p className="px-2.5 pt-2.5 pb-2 text-ink-faint text-label">
              No channels match “{query.trim()}”
            </p>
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
                  onJoin={() => join.mutate(channel.conversation.id)}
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
        <CommandMenuFooter action={<CreateChannelButton />} hints={HINTS} />
      </Command>
    </CommandDialog>
  );
}
