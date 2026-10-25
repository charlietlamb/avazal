import type { DirectoryChannel } from "@avazal/schema/chat-channels-api";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { Button } from "@avazal/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { patchChatSearch } from "@/chat/chat-view";
import { failureReason } from "@/chat/composer/send-failure";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { channelDirectoryQuery } from "@/chat/directory-queries";
import { useChannelActions } from "@/chat/use-channel-actions";
import {
  FIELD,
  FIELD_COUNT,
  FIELD_INPUT,
} from "@/components/chat/channels/field-styles";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SearchIcon } from "@/components/chat/chat-icons";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import {
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";

const metaOf = ({ conversation, joined, memberCount }: DirectoryChannel) => {
  const members = memberCount === 1 ? "1 member" : `${memberCount} members`;
  if (conversation.archived) {
    return "Archived · read only";
  }
  if (joined) {
    return `Joined · ${members}`;
  }
  return [members, conversation.purpose].filter(Boolean).join(" · ");
};

function ChannelRow({
  channel,
  onJoin,
  onOpen,
  pending,
}: {
  readonly channel: DirectoryChannel;
  readonly onJoin: () => void;
  readonly onOpen: () => void;
  readonly pending: boolean;
}) {
  const { conversation, joined } = channel;
  const joinable = !(joined || conversation.archived);
  return (
    <div className="group flex shrink-0 items-center gap-2.5 rounded-md p-2 hover:bg-chip">
      <ConversationIcon
        className="size-3.5 shrink-0 text-ink-muted"
        conversation={conversation}
      />
      <button
        className="flex min-w-0 flex-1 flex-col gap-0.5 text-left outline-none"
        onClick={onOpen}
        type="button"
      >
        <span className="truncate font-medium text-ink-secondary text-label leading-4 group-hover:text-ink">
          {conversation.name}
        </span>
        <span className="truncate text-ink-muted text-xs">
          {metaOf(channel)}
        </span>
      </button>
      {joinable ? (
        <Button
          disabled={pending}
          onClick={onJoin}
          size="mail-sm"
          variant="line"
        >
          Join
        </Button>
      ) : (
        <span className="text-ink-subtle text-xs">
          {conversation.archived ? "Archived" : "Joined"}
        </span>
      )}
    </div>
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
  const directory = useQuery(
    channelDirectoryQuery(backend, workspaceId, query)
  );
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
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open
    >
      <DialogContent
        className={cn(DIALOG_FRAME, "gap-3 sm:max-w-120")}
        showCloseButton={false}
      >
        <DialogTitle className={DIALOG_TITLE}>Browse channels</DialogTitle>
        <div
          className={cn(FIELD, "flex h-8 shrink-0 items-center gap-2 px-2.5")}
        >
          <SearchIcon className="size-3.5 shrink-0 text-ink-subtle" />
          <input
            aria-label="Search channels"
            autoFocus
            className={FIELD_INPUT}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search channels"
            value={query}
          />
          <span className={FIELD_COUNT}>
            {directory.data === undefined ? "" : `${publicCount} public`}
          </span>
        </div>
        {join.isError ? (
          <p className="text-destructive text-xs">
            {failureReason(
              join.error,
              capabilities?.linkOut?.label ?? "The chat service"
            )}
          </p>
        ) : null}
        <div className="flex h-90 flex-col overflow-y-auto">
          {channels.map((channel) => (
            <ChannelRow
              channel={channel}
              key={channel.conversation.id}
              onJoin={() => join.mutate(channel.conversation.id)}
              onOpen={() => open(channel.conversation.id)}
              pending={join.isPending}
            />
          ))}
          {directory.data !== undefined && channels.length === 0 ? (
            <p className="px-2 py-6 text-center text-ink-subtle text-label">
              No channels match “{query.trim()}”
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
