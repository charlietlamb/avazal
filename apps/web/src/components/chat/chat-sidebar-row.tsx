import type { SidebarRow } from "@avazal/schema/chat-api";
import { SidebarItem } from "@avazal/ui/components/sidebar-item";
import { weekStamp } from "@avazal/ui/lib/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { memo, type ReactNode } from "react";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import {
  conversationSpeaker,
  conversationTitle,
  isChannel,
  isDirect,
  type Speaker,
} from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import type { RowSync } from "@/chat/workspace-state";
import { ChannelRowCount } from "@/components/chat/channels/channel-row-count";
import { ChannelRowIcon } from "@/components/chat/channels/channel-row-icon";
import {
  SidebarChannelMenu,
  SidebarDirectMenu,
} from "@/components/chat/channels/sidebar-channel-menu";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { OrgBadge } from "@/components/chat/org-badge";

const leadingOf = (
  row: SidebarRow,
  speaker: Speaker | null,
  avatars: boolean
): ReactNode => {
  if (speaker === null) {
    return <ChannelRowIcon conversation={row.conversation} />;
  }
  if (avatars) {
    return (
      <ChatAvatar
        className="rounded-xs text-2xs"
        size="row"
        speaker={speaker}
      />
    );
  }
  return (
    <span className="flex w-4 shrink-0 justify-center">
      <span className="size-2 rounded-full ring-1 ring-ink-faint ring-inset" />
    </span>
  );
};

export const ChatSidebarRow = memo(function ChatSidebarRow({
  active,
  row,
  sync = "ready",
}: {
  readonly active: boolean;
  readonly row: SidebarRow;
  readonly sync?: RowSync;
}) {
  const { me, members, now, orgs } = useChatDirectory();
  const { dmAvatars } = useChatDisplay();
  const { conversation } = row;
  const unread = row.unread > 0 && !row.muted;
  const direct = isDirect(conversation);
  const latestLabel =
    conversation.latestMessageAt === null
      ? ""
      : weekStamp(conversation.latestMessageAt, now);
  const speaker = conversationSpeaker(conversation, members, me);
  const org =
    conversation.dmMemberId === null
      ? null
      : externalOrg(members.get(conversation.dmMemberId), orgsById(orgs));
  const button = (
    <SidebarItem.Button
      active={active}
      className={cn(
        unread && "font-semibold text-ink",
        row.muted && "opacity-60",
        sync !== "ready" && "text-ink-subtle [&_svg]:text-ink-subtle"
      )}
      render={
        <ChatLink
          to={{
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
          }}
        />
      }
    >
      {leadingOf(row, speaker, dmAvatars)}
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <span
          className={cn(
            "min-w-14 flex-1 truncate",
            conversation.shared === "pending" && "text-ink-subtle"
          )}
        >
          {conversationTitle(conversation, members)}
        </span>
        {conversation.kind === "self" ? (
          <span className="font-normal text-ink-faint text-xs">you</span>
        ) : null}
        {conversation.preview === true ? (
          <span className="font-normal text-ink-faint text-xs">not joined</span>
        ) : null}
        {org === null ? null : (
          <OrgBadge
            className="max-w-14 shrink self-center"
            org={org}
            size="sm"
          />
        )}
      </span>
      {direct ? (
        <SidebarItem.Slot className="w-14" variant="time">
          {latestLabel}
        </SidebarItem.Slot>
      ) : (
        <ChannelRowCount
          row={row}
          syncing={sync === "active"}
          unread={unread}
        />
      )}
    </SidebarItem.Button>
  );
  return (
    <SidebarItem>
      {isChannel(conversation) ? (
        <SidebarChannelMenu conversation={conversation} unread={unread}>
          {button}
        </SidebarChannelMenu>
      ) : (
        <SidebarDirectMenu conversation={conversation}>
          {button}
        </SidebarDirectMenu>
      )}
    </SidebarItem>
  );
});
