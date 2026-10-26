import type { SidebarRow } from "@avazal/schema/chat-api";
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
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
import { sidebarTime } from "@/chat/chat-time";
import { ChannelRowCount } from "@/components/chat/channels/channel-row-count";
import { ChannelRowIcon } from "@/components/chat/channels/channel-row-icon";
import { SidebarChannelMenu } from "@/components/chat/channels/sidebar-channel-menu";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { OrgLabel } from "@/components/chat/org-label";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";

const COUNT = "font-normal text-2xs text-ink-faint tabular-nums leading-3.5";

const leadingOf = (
  row: SidebarRow,
  speaker: Speaker | null,
  avatars: boolean
): ReactNode => {
  if (speaker === null) {
    return <ChannelRowIcon conversation={row.conversation} />;
  }
  if (avatars) {
    return <ChatAvatar className="rounded-xs" size="xs" speaker={speaker} />;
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
}: {
  readonly active: boolean;
  readonly row: SidebarRow;
}) {
  const { me, members, now, orgs } = useChatDirectory();
  const { dmAvatars } = useChatDisplay();
  const { conversation } = row;
  const unread = row.unread > 0 && !row.muted;
  const direct = isDirect(conversation);
  const latestLabel =
    conversation.latestMessageAt === null
      ? ""
      : sidebarTime(conversation.latestMessageAt, now);
  const speaker = conversationSpeaker(conversation, members, me);
  const org =
    conversation.dmMemberId === null
      ? null
      : externalOrg(members.get(conversation.dmMemberId), orgsById(orgs));
  const button = (
    <SidebarMenuButton
      className={cn(
        SIDEBAR_ITEM,
        direct && !unread && "font-book",
        unread && "font-semibold text-ink",
        row.muted && "opacity-60"
      )}
      isActive={active}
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
            "truncate",
            conversation.shared === "pending" && "text-ink-subtle"
          )}
        >
          {conversationTitle(conversation, members)}
        </span>
        {conversation.kind === "self" ? (
          <span className="font-normal text-ink-faint text-xs">you</span>
        ) : null}
        {org === null ? null : <OrgLabel className="self-center" org={org} />}
      </span>
      {direct ? (
        <span className={cn(COUNT, "w-13 shrink-0 text-right")}>
          <span key={latestLabel}>{latestLabel}</span>
        </span>
      ) : (
        <ChannelRowCount className={COUNT} row={row} unread={unread} />
      )}
    </SidebarMenuButton>
  );
  return (
    <SidebarMenuItem>
      {isChannel(conversation) ? (
        <SidebarChannelMenu conversation={conversation}>
          {button}
        </SidebarChannelMenu>
      ) : (
        button
      )}
    </SidebarMenuItem>
  );
});
