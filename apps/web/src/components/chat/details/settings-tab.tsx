import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { postingLines } from "@/chat/channel-admin";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { isChannel } from "@/chat/chat-directory";
import { failureReason } from "@/chat/composer/send-failure";
import { useChannelActions } from "@/chat/use-channel-actions";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArchiveIcon, LockIcon, TrashIcon } from "@/components/chat/chat-icons";
import { NameRow } from "@/components/chat/details/about-tab";
import { DetailRow, DetailValue } from "@/components/chat/details/detail-row";
import { LinkOutLabel } from "@/components/chat/link-out-label";

const ACTION_ROW =
  "flex h-9 w-full shrink-0 items-center gap-2.5 rounded-lg text-left text-label leading-5 [&_svg]:size-3.5 [&_svg]:shrink-0";

function LinkOutRow({
  children,
  conversationId,
  danger = false,
  icon,
}: {
  readonly children: ReactNode;
  readonly conversationId: ConversationId;
  readonly danger?: boolean;
  readonly icon: ReactNode;
}) {
  const { capabilities } = useChatDirectory();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <div
      className={cn(
        ACTION_ROW,
        danger ? "text-destructive" : "text-ink-body [&_svg]:text-icon"
      )}
    >
      {icon}
      <span className="flex-1">{children}</span>
      <LinkOutLabel
        className="font-medium text-ink-muted text-xs [&_svg]:size-2.5 [&_svg]:text-ink-faint"
        prefix="Open in"
        to={conversationId}
      />
    </div>
  );
}

export function SettingsTab({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const { capabilities } = useChatDirectory();
  const { act } = useChannelActions(conversation.workspaceId);
  const unarchive = useMutation({
    mutationFn: () =>
      act({ conversationId: conversation.id, action: "unarchive" }),
  });
  const channel = isChannel(conversation);
  const change = (
    <LinkOutLabel
      className="shrink-0 font-medium text-ink-muted text-xs [&_svg]:size-2.5 [&_svg]:text-ink-faint"
      prefix="Change in"
      to={conversation.id}
    />
  );
  return (
    <>
      {channel ? <NameRow conversation={conversation} /> : null}
      <DetailRow action={change} title="Posting permissions">
        {postingLines(conversation).map((line) => (
          <DetailValue key={line}>{line}</DetailValue>
        ))}
      </DetailRow>
      {channel && capabilities?.huddles ? (
        <DetailRow action={change} title="Huddles">
          <DetailValue>
            Members can start and join huddles in this channel
          </DetailValue>
        </DetailRow>
      ) : null}
      {channel ? (
        <div className="flex flex-col pt-3 pb-4">
          {conversation.kind === "channel" ? (
            <LinkOutRow conversationId={conversation.id} icon={<LockIcon />}>
              Change to a private channel
            </LinkOutRow>
          ) : null}
          {conversation.archived ? (
            <button
              className={cn(ACTION_ROW, "text-ink-body [&_svg]:text-icon")}
              disabled={unarchive.isPending}
              onClick={() => unarchive.mutate()}
              type="button"
            >
              <ArchiveIcon />
              <span className="flex-1">Unarchive channel</span>
              {unarchive.isError ? (
                <span className="text-destructive text-xs">
                  {failureReason(
                    unarchive.error,
                    capabilities?.linkOut?.label ?? "The chat service"
                  )}
                </span>
              ) : null}
            </button>
          ) : (
            <button
              className={cn(ACTION_ROW, "text-destructive")}
              onClick={() =>
                openChannelDialog({ kind: "archive", conversation })
              }
              type="button"
            >
              <ArchiveIcon />
              <span className="flex-1">Archive channel for everyone</span>
            </button>
          )}
          <LinkOutRow
            conversationId={conversation.id}
            danger
            icon={<TrashIcon />}
          >
            Delete this channel
          </LinkOutRow>
        </div>
      ) : null}
    </>
  );
}
