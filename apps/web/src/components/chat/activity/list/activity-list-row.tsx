import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import {
  channelExternalOrgs,
  orgsById,
  rowExternalOrgs,
} from "@/chat/channels/channel-admin";
import { activityTime } from "@/chat/chat-time";
import {
  conversationSpeaker,
  conversationTitle,
  isDirect,
} from "@/chat/directory/chat-directory";
import { useChatDisplay } from "@/chat/view/chat-display";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ChannelRowCount } from "@/components/chat/channels/channel-row-count";
import { ChatLink } from "@/components/chat/chat-link";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SidebarRowCompany } from "@/components/chat/sidebar/sidebar-row-company";
import { SidebarRowLeading } from "@/components/chat/sidebar/sidebar-row-leading";
import { usePaneId } from "@/panes/pane-context";

export const ActivityListRow = memo(function ActivityListRow({
  active,
  recent,
  row,
  tab,
}: {
  readonly active: boolean;
  readonly recent: boolean;
  readonly row: SidebarRow;
  readonly tab: ShownActivityTab;
}) {
  const { me, members, now, orgs } = useChatDirectory();
  const { dmAvatars } = useChatDisplay();
  const { conversation } = row;
  const inPane = usePaneId() !== null;
  const direct = isDirect(conversation);
  const unread = row.unread > 0 || row.mentions > 0;
  const companies = direct
    ? rowExternalOrgs(row, members, orgsById(orgs))
    : channelExternalOrgs(row, orgsById(orgs));
  const at = conversation.latestMessageAt;
  return (
    <SidebarRowCompany orgs={companies}>
      <SidebarItem.Button
        active={active}
        className={cn(
          "h-7",
          unread && "font-semibold text-ink",
          row.muted && "opacity-60"
        )}
        render={
          <ChatLink
            to={
              /* A pane has no room for the preview, so a row opens the conversation there. */
              inPane
                ? {
                    kind: "conversation",
                    conversationId: conversation.id,
                    threadId: null,
                  }
                : { kind: "activity", tab, conversationId: conversation.id }
            }
          />
        }
      >
        <SidebarRowLeading
          avatars={dmAvatars}
          conversation={conversation}
          org={companies[0] ?? null}
          speaker={conversationSpeaker(conversation, members, me)}
        />
        <SidebarItem.Label>
          {conversationTitle(conversation, members)}
        </SidebarItem.Label>
        {recent && at !== null ? (
          <SidebarItem.Slot variant="time">
            {activityTime(at, now)}
          </SidebarItem.Slot>
        ) : (
          <ChannelRowCount
            attention={row.mentions || (direct ? row.unread : 0)}
            idle={row.unread > 0 ? row.unread : null}
            row={row}
            syncing={false}
          />
        )}
      </SidebarItem.Button>
    </SidebarRowCompany>
  );
});
