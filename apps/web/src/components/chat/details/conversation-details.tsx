import type { ConversationDetail } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import type { SlackSession } from "@/chat/channels/use-slack-mutation";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { detailsSearch } from "@/chat/search/chat-search-patches";
import type { DetailsTab } from "@/chat/view/chat-view";
import { useChatNavigate } from "@/chat/view/use-chat-navigate";
import { copyConversationId } from "@/components/chat/channels/menus/conversation-commands";
import { AboutTab } from "@/components/chat/details/about-tab";
import { AppsTab } from "@/components/chat/details/apps-tab";
import { AutomationsTab } from "@/components/chat/details/automations-tab";
import { DesktopOnlyTab } from "@/components/chat/details/desktop-only-tab";
import { DetailsHeader } from "@/components/chat/details/details-header";
import { DetailsTabs } from "@/components/chat/details/details-tabs";
import { MembersTab } from "@/components/chat/details/members-tab";
import { SettingsTab } from "@/components/chat/details/settings-tab";

function TabBody({
  conversation,
  detail,
  session,
  tab,
}: {
  readonly conversation: Conversation;
  readonly detail: ConversationDetail | null;
  readonly session: SlackSession | null;
  readonly tab: DetailsTab;
}) {
  switch (tab) {
    case "members":
      return <MembersTab conversation={conversation} />;
    case "settings":
      return <SettingsTab conversation={conversation} session={session} />;
    case "apps":
      return session === null ? (
        <DesktopOnlyTab subject="Agents and apps" />
      ) : (
        <AppsTab conversation={conversation} session={session} />
      );
    case "automations":
      return session === null ? (
        <DesktopOnlyTab subject="Automations" />
      ) : (
        <AutomationsTab conversation={conversation} session={session} />
      );
    default:
      return <AboutTab conversation={conversation} detail={detail} />;
  }
}

export function ConversationDetails({
  conversation,
  detail,
  tab,
}: {
  readonly conversation: Conversation;
  readonly detail: ConversationDetail | null;
  readonly tab: DetailsTab;
}) {
  const navigate = useChatNavigate();
  const backend = useDirectoryBackend();
  const session = useSlackSession();
  const members = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  );
  const close = () => {
    navigate(detailsSearch(null));
  };
  const shown = detail?.conversation.id === conversation.id ? detail : null;
  return (
    <DialogFrame
      className="h-140 gap-0 overflow-hidden p-0"
      onClose={close}
      open
      width="details"
    >
      <DetailsHeader conversation={conversation} onClose={close} />
      <DetailsTabs
        memberCount={shown?.memberCount ?? members.data?.members.length ?? null}
        session={session}
        tab={tab}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pt-1 [scrollbar-gutter:stable]">
        <TabBody
          conversation={conversation}
          detail={shown}
          session={session}
          tab={tab}
        />
      </div>
      <div className="flex shrink-0 items-center gap-2 border-border border-t px-5 py-3 text-xs">
        <span className="flex-1 truncate font-mono text-ink-subtle">
          Channel ID: {conversation.externalId}
        </span>
        <button
          className={cn(
            "font-medium text-ink-muted outline-none hover:text-ink",
            FOCUS_RING
          )}
          onClick={() => copyConversationId(conversation)}
          type="button"
        >
          Copy channel ID
        </button>
      </div>
    </DialogFrame>
  );
}
