import type { Conversation } from "@avazal/schema/chat";
import type { ConversationDetail } from "@avazal/schema/chat-api";
import { Dialog, DialogContent } from "@avazal/ui/components/ui/dialog";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type DetailsTab, detailsSearch } from "@/chat/chat-view";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { conversationMembersQuery } from "@/chat/directory-queries";
import { copyConversationId } from "@/components/chat/channels/conversation-commands";
import { DIALOG_SURFACE } from "@/components/chat/delete-message-dialog";
import { AboutTab } from "@/components/chat/details/about-tab";
import { DetailsHeader } from "@/components/chat/details/details-header";
import { DetailsTabs } from "@/components/chat/details/details-tabs";
import { MembersTab } from "@/components/chat/details/members-tab";
import { SettingsTab } from "@/components/chat/details/settings-tab";

function TabBody({
  conversation,
  detail,
  tab,
}: {
  readonly conversation: Conversation;
  readonly detail: ConversationDetail | null;
  readonly tab: DetailsTab;
}) {
  switch (tab) {
    case "members":
      return <MembersTab conversation={conversation} />;
    case "settings":
      return <SettingsTab conversation={conversation} />;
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
  const navigate = useNavigate();
  const backend = useDirectoryBackend();
  const members = useQuery(
    conversationMembersQuery(backend, conversation.workspaceId, conversation.id)
  );
  const close = () => {
    navigate({ to: ".", search: detailsSearch(null) }).catch(() => undefined);
  };
  const shown = detail?.conversation.id === conversation.id ? detail : null;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
      open
    >
      <DialogContent
        className={cn(DIALOG_SURFACE, "gap-0 p-0 sm:max-w-150")}
        showCloseButton={false}
      >
        <DetailsHeader conversation={conversation} onClose={close} />
        <DetailsTabs
          memberCount={
            shown?.memberCount ?? members.data?.members.length ?? null
          }
          tab={tab}
        />
        <div className="flex h-105 flex-col overflow-y-auto px-5 pt-1 [scrollbar-gutter:stable]">
          <TabBody conversation={conversation} detail={shown} tab={tab} />
        </div>
        <div className="flex items-center gap-2 border-border border-t px-5 py-3 text-xs">
          <span className="flex-1 truncate text-ink-subtle">
            Channel ID: {conversation.externalId}
          </span>
          <button
            className={`font-medium text-ink-muted outline-none hover:text-ink ${FOCUS_RING}`}
            onClick={() => copyConversationId(conversation)}
            type="button"
          >
            Copy channel ID
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
