import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { weekStamp } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import {
  channelExternalOrgs,
  orgsById,
  rowExternalOrgs,
} from "@/chat/channels/channel-admin";
import {
  conversationSpeaker,
  conversationTitle,
  isChannel,
  isDirect,
} from "@/chat/directory/chat-directory";
import { sidebarAttention } from "@/chat/sidebar/sidebar-unread";
import { useChatDisplay } from "@/chat/view/chat-display";
import type { RowSync } from "@/chat/workspace/workspace-state";
import { ChannelRowCount } from "@/components/chat/channels/channel-row-count";
import { SidebarChannelMenu } from "@/components/chat/channels/menus/sidebar-channel-menu";
import { SidebarDirectMenu } from "@/components/chat/channels/menus/sidebar-direct-menu";
import { ChatLink } from "@/components/chat/chat-link";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SidebarJumpKey } from "@/components/chat/sidebar/sidebar-jump-key";
import { SidebarRowCompany } from "@/components/chat/sidebar/sidebar-row-company";
import { SidebarRowLeading } from "@/components/chat/sidebar/sidebar-row-leading";
import { focusPrimaryInput } from "@/lib/input/primary-input";
import { focusedPaneCard } from "@/panes/pane-store";

const WIDEST_STAMP = "12:00 AM";

export const ChatSidebarRow = memo(function ChatSidebarRow({
  active,
  jumpTarget = false,
  row,
  sync = "ready",
}: {
  readonly active: boolean;
  readonly jumpTarget?: boolean;
  readonly row: SidebarRow;
  readonly sync?: RowSync;
}) {
  const { capabilities, me, members, now, orgs } = useChatDirectory();
  const { dmAvatars } = useChatDisplay();
  const { conversation } = row;
  const unread = row.unread > 0 && !row.muted;
  const attention = sidebarAttention(row);
  const direct = isDirect(conversation);
  const latestLabel =
    conversation.latestMessageAt === null
      ? ""
      : weekStamp(conversation.latestMessageAt, now);
  const speaker = conversationSpeaker(conversation, members, me);
  const companies = direct
    ? rowExternalOrgs(row, members, orgsById(orgs))
    : channelExternalOrgs(row, orgsById(orgs));
  const trailing = (
    <ChannelRowCount
      attention={attention}
      idle={
        direct ? (
          <span className="grid font-normal *:col-start-1 *:row-start-1">
            <span aria-hidden="true" className="invisible">
              {WIDEST_STAMP}
            </span>
            <span className="text-right" data-slot="sidebar-time">
              {latestLabel}
            </span>
          </span>
        ) : (
          <span className="text-ink-muted">{unread ? row.unread : null}</span>
        )
      }
      row={row}
      syncing={sync === "active"}
    />
  );
  const trigger = (
    <SidebarRowCompany orgs={companies}>
      <SidebarItem.Button
        active={active}
        className={cn(
          "h-7",
          (unread || attention > 0) && "font-semibold text-ink",
          row.muted && "opacity-60",
          sync !== "ready" && "text-ink-subtle [&_svg]:text-ink-subtle"
        )}
        data-newest={jumpTarget && unread ? "" : undefined}
        render={
          <ChatLink
            onClick={
              active
                ? () =>
                    focusPrimaryInput(document, focusedPaneCard() ?? document)
                : undefined
            }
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
        {jumpTarget ? <SidebarJumpKey>{trailing}</SidebarJumpKey> : trailing}
      </SidebarItem.Button>
    </SidebarRowCompany>
  );
  return (
    <SidebarItem>
      {isChannel(conversation) ? (
        <SidebarChannelMenu
          conversation={conversation}
          linkOut={Boolean(capabilities?.linkOut)}
          muted={row.muted}
          unread={unread}
        >
          {trigger}
        </SidebarChannelMenu>
      ) : (
        <SidebarDirectMenu conversation={conversation}>
          {trigger}
        </SidebarDirectMenu>
      )}
    </SidebarItem>
  );
});
