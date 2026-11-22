import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import { ChatsIcon } from "@phosphor-icons/react";
import { memo } from "react";
import {
  channelExternalOrgs,
  orgsById,
  rowExternalOrgs,
} from "@/chat/channels/channel-admin";
import {
  conversationSpeaker,
  conversationTitle,
  isDirect,
} from "@/chat/directory/chat-directory";
import { useChatDisplay } from "@/chat/view/chat-display";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { SidebarRowCompany } from "@/components/chat/sidebar/sidebar-row-company";
import { SidebarRowLeading } from "@/components/chat/sidebar/sidebar-row-leading";
import { usePaneId } from "@/panes/pane-context";

export const ActivityListRow = memo(function ActivityListRow({
  active,
  replies,
  row,
  tab,
}: {
  readonly active: boolean;
  readonly replies: boolean;
  readonly row: SidebarRow;
  readonly tab: ShownActivityTab;
}) {
  const { me, members, orgs } = useChatDirectory();
  const { dmAvatars } = useChatDisplay();
  const { conversation } = row;
  const inPane = usePaneId() !== null;
  const unread = row.unread > 0 || row.mentions > 0;
  const companies = isDirect(conversation)
    ? rowExternalOrgs(row, members, orgsById(orgs))
    : channelExternalOrgs(row, orgsById(orgs));
  return (
    <SidebarRowCompany orgs={companies}>
      <SidebarItem.Button
        active={active}
        className={cn(
          "h-7",
          (unread || replies) && "font-semibold text-ink",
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
        <span className="flex-1 truncate">
          {conversationTitle(conversation, members)}
        </span>
        <SidebarItem.Slot variant="count">
          {unread ? row.mentions || row.unread : null}
          {!unread && replies ? (
            <ChatsIcon aria-label="New thread replies" className="size-3.5" />
          ) : null}
        </SidebarItem.Slot>
      </SidebarItem.Button>
    </SidebarRowCompany>
  );
});
