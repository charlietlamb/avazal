import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { Button } from "@avazal/ui/components/buttons/button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { Kbd } from "@avazal/ui/components/kbd";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { externalOrgsOf, orgsById } from "@/chat/channels/channel-admin";
import { conversationTitle } from "@/chat/directory/chat-directory";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation/conversation-icon";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
  return (
    <HeaderBar size="pane">
      {conversation.dmMemberId === null ? (
        <ConversationIcon
          className="size-4 shrink-0 text-ink-secondary"
          conversation={conversation}
        />
      ) : null}
      <HeaderBar.Title className="shrink-0 text-title">
        {conversationTitle(conversation, members)}
      </HeaderBar.Title>
      <HeaderBar.Note className="text-ink-faint text-label leading-5">
        {noteOf(row, org?.name ?? null)}
      </HeaderBar.Note>
      <HeaderBar.Actions className="gap-1">
        <Button
          className="gap-1.5 px-2 text-ink-muted"
          onClick={onMarkRead}
          size="compact-md"
          variant="ghost"
        >
          Mark read
          <Kbd>E</Kbd>
        </Button>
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
    </HeaderBar>
  );
}
