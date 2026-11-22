import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useNavigate } from "@tanstack/react-router";
import {
  archiveCopy,
  kickCopy,
  leaveCopy,
  makePrivateCopy,
  unarchiveCopy,
} from "@/chat/channels/channel-copy";
import {
  type ChannelDialog,
  closeChannelDialog,
  isSectionDialog,
  useChannelDialog,
} from "@/chat/channels/channel-dialogs";
import { useChannelActions } from "@/chat/channels/use-channel-actions";
import { useMakePrivate } from "@/chat/channels/use-make-private";
import { detailsSearch } from "@/chat/search/chat-search-patches";
import { BrowseChannelsDialog } from "@/components/chat/channels/browse/browse-channels-dialog";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import { CreateChannelDialog } from "@/components/chat/channels/create/create-channel-dialog";
import { EditConversationDialog } from "@/components/chat/channels/edit-conversation-dialog";
import { FeaturedWorkflowsDialog } from "@/components/chat/channels/featured-workflows/featured-workflows-dialog";
import { AddPeopleDialog } from "@/components/chat/channels/members/add-people-dialog";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { SidebarSectionDialogs } from "@/components/chat/sidebar/sections/sidebar-section-dialogs";

function Dialogs({
  dialog,
  workspaceId,
}: {
  readonly dialog: ChannelDialog;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const navigate = useNavigate();
  const { act, kick } = useChannelActions(workspaceId);
  const provider = useServiceLabel();
  const makePrivate = useMakePrivate();
  if (isSectionDialog(dialog)) {
    return <SidebarSectionDialogs dialog={dialog} />;
  }
  switch (dialog.kind) {
    case "create":
      return (
        <CreateChannelDialog
          onClose={closeChannelDialog}
          workspaceId={workspaceId}
        />
      );
    case "browse":
      return (
        <BrowseChannelsDialog
          onClose={closeChannelDialog}
          workspaceId={workspaceId}
        />
      );
    case "edit":
      return (
        <EditConversationDialog
          conversation={dialog.conversation}
          field={dialog.field}
          onClose={closeChannelDialog}
        />
      );
    case "workflows":
      return (
        <FeaturedWorkflowsDialog
          conversation={dialog.conversation}
          onClose={closeChannelDialog}
        />
      );
    case "invite":
      return (
        <AddPeopleDialog
          audience={dialog.audience}
          conversation={dialog.conversation}
          onClose={closeChannelDialog}
        />
      );
    case "kick":
      return (
        <ChannelConfirmDialog
          {...kickCopy(dialog.conversation, dialog.member, provider)}
          onClose={closeChannelDialog}
          onConfirm={() =>
            kick({
              conversationId: dialog.conversation.id,
              memberId: dialog.member.externalId,
            })
          }
        />
      );
    case "leave":
      return (
        <ChannelConfirmDialog
          {...leaveCopy(dialog.conversation, provider)}
          onClose={closeChannelDialog}
          onConfirm={() =>
            act({
              conversationId: dialog.conversation.id,
              action: "leave",
            }).then(() => navigate({ to: ".", search: detailsSearch(null) }))
          }
        />
      );
    case "make-private":
      return (
        <ChannelConfirmDialog
          {...makePrivateCopy(dialog.conversation)}
          note={
            provider === null
              ? undefined
              : `If your workspace only lets admins do this, ${provider}'s error shows here.`
          }
          onClose={closeChannelDialog}
          onConfirm={() => makePrivate(dialog.conversation)}
        />
      );
    case "unarchive":
      return (
        <ChannelConfirmDialog
          {...unarchiveCopy(dialog.conversation, provider)}
          destructive={false}
          onClose={closeChannelDialog}
          onConfirm={() =>
            act({
              conversationId: dialog.conversation.id,
              action: "unarchive",
            })
          }
        />
      );
    default:
      return (
        <ChannelConfirmDialog
          {...archiveCopy(dialog.conversation)}
          note={
            provider === null
              ? undefined
              : `If your workspace only lets admins archive, ${provider}'s error shows here.`
          }
          onClose={closeChannelDialog}
          onConfirm={() =>
            act({
              conversationId: dialog.conversation.id,
              action: "archive",
            })
          }
        />
      );
  }
}

export function ChannelDialogsHost() {
  const { workspaceId } = useChatDirectory();
  const dialog = useChannelDialog();
  return workspaceId === null ? null : (
    <DialogPresence value={dialog}>
      {(shown) => <Dialogs dialog={shown} workspaceId={workspaceId} />}
    </DialogPresence>
  );
}
