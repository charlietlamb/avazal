import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { weekStamp } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { orgsById, rowExternalOrgs } from "@/chat/channel-admin";
import {
  conversationSpeaker,
  conversationTitle,
  isChannel,
  isDirect,
} from "@/chat/chat-directory";
import { useChatDisplay } from "@/chat/chat-display";
import type { RowSync } from "@/chat/workspace-state";
import { ChannelRowCount } from "@/components/chat/channels/channel-row-count";
import { SidebarChannelMenu } from "@/components/chat/channels/sidebar-channel-menu";
import { SidebarDirectMenu } from "@/components/chat/channels/sidebar-direct-menu";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { SidebarRowCompany } from "@/components/chat/sidebar-row-company";
import { SidebarRowLeading } from "@/components/chat/sidebar-row-leading";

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
  const companies = direct ? rowExternalOrgs(row, members, orgsById(orgs)) : [];
  const button = (
    <SidebarItem.Button
      active={active}
      className={cn(
        "h-6.5",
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
      <SidebarRowLeading
        avatars={dmAvatars}
        conversation={conversation}
        org={companies[0] ?? null}
        speaker={speaker}
      />
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <span
          className={cn(
            "flex-1 truncate",
            conversation.shared === "pending" && "text-ink-subtle"
          )}
        >
          {conversationTitle(conversation, members)}
        </span>
        {conversation.kind === "self" ? (
          <span className="font-normal text-ink-faint text-xs">you</span>
        ) : null}
      </span>
      {direct ? (
        <SidebarItem.Slot className="w-auto" variant="time">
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
          <SidebarRowCompany orgs={companies}>{button}</SidebarRowCompany>
        </SidebarDirectMenu>
      )}
    </SidebarItem>
  );
});
