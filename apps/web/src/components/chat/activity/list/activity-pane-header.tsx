import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { ArrowSquareOutIcon, CheckIcon } from "@phosphor-icons/react";
import { externalOrgsOf, orgsById } from "@/chat/channels/channel-admin";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { MarkReadButton } from "@/components/chat/activity/mark-read-button";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { usePaneBar } from "@/panes/frame/pane-header";

const noteOf = (row: SidebarRow, org: string | null) => {
  const count = Math.max(row.unread, row.mentions);
  const state = count === 0 ? "Caught up" : `${count} new`;
  return org === null ? state : `${org} · ${state}`;
};

export function ActivityPaneHeader({
  memberIds,
  onMarkRead,
  row,
}: {
  readonly memberIds: readonly string[];
  readonly onMarkRead: () => void;
  readonly row: SidebarRow;
}) {
  const { members, orgs } = useChatDirectory();
  const { conversation } = row;
  const org =
    externalOrgsOf(
      memberIds.map((id) => members.get(id)),
      orgsById(orgs)
    )[0] ?? null;
  const bar = usePaneBar();
  return (
    <HeaderBar
      className={bar.className}
      data-pane-drag={bar.id ?? undefined}
      size="pane"
    >
      {bar.lead}
      {conversation.dmMemberId === null ? (
        <ConversationIcon
          className="size-4 shrink-0 text-ink-secondary"
          conversation={conversation}
        />
      ) : null}
      <HeaderBar.Title
        className="min-w-0 truncate text-title"
        data-pane-title={bar.id === null ? undefined : ""}
      >
        {conversationTitle(conversation, members)}
      </HeaderBar.Title>
      <HeaderBar.Note className="text-ink-faint text-label leading-5">
        {noteOf(row, org?.name ?? null)}
      </HeaderBar.Note>
      <HeaderBar.Actions className="gap-1">
        <MarkReadButton
          icon={CheckIcon}
          label="Mark read"
          onClick={onMarkRead}
          shortcut="E"
        />
        <ChatLink
          aria-label="Open conversation"
          className={iconButtonVariants({ size: "lg", variant: "toolbar" })}
          to={{
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
          }}
        >
          <ArrowSquareOutIcon aria-hidden="true" />
        </ChatLink>
      </HeaderBar.Actions>
      {bar.trail}
    </HeaderBar>
  );
}
