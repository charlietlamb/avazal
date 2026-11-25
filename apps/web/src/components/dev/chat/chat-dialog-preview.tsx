import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useState } from "react";
import { archiveCopy, leaveCopy } from "@/chat/channels/channel-copy";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import { SlackConnectDialog } from "@/components/chat/channels/connect/slack-connect-dialog";
import { CreateChannelDialog } from "@/components/chat/channels/create/create-channel-dialog";
import { EditConversationDialog } from "@/components/chat/channels/edit-conversation-dialog";
import { AddPeopleDialog } from "@/components/chat/channels/members/add-people-dialog";
import { SnippetDialog } from "@/components/chat/composer/toolbar/snippet-dialog";
import { DisconnectWorkspaceDialog } from "@/components/chat/connect/disconnect-workspace-dialog";
import { ForwardMessageDialog } from "@/components/chat/forward/forward-message-dialog";
import { DeleteMessageDialog } from "@/components/chat/message/delete-message-dialog";
import { NewMessageForm } from "@/components/chat/new-message/new-message-form";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { dialogResult } from "@/components/dev/chat/backends/chat-dialog-backend";
import { fixtureConnection } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { FIXTURE_BOARD } from "@/components/dev/chat/fixtures/chat-fixture-store";
import { connectFixture } from "@/components/dev/chat/fixtures/connect-fixture";
import type {
  DialogScene,
  DialogState,
} from "@/components/dev/chat/scenes/chat-dialog-scenes";

const { workspace } = fixtureConnection(FIXTURE_BOARD, "live");

export function ChatDialogPreview({
  messages,
  scene,
  state,
}: {
  readonly messages: readonly ChatMessage[];
  readonly scene: DialogScene;
  readonly state: DialogState;
}) {
  const { conversations, members, me, workspaceId } = useChatDirectory();
  const provider = useServiceLabel();
  const [open, setOpen] = useState(true);
  const [snippet, setSnippet] = useState<{
    sharing: boolean;
    error: string | null;
  }>({ sharing: false, error: null });
  const close = () => setOpen(false);
  const conversation =
    [...conversations.values()].find(
      (item) => item.name === (scene === "add-people" ? "leadership" : "design")
    ) ?? [...conversations.values()].find((item) => item.kind === "channel");
  const member = me === null ? undefined : members.get(me);
  const message = messages.find((item) => item.kind === "message");
  const run = () => dialogResult(state, () => Promise.resolve());
  if (conversation === undefined || workspaceId === null) {
    return null;
  }
  const dialog = () => {
    switch (scene) {
      case "slack-connect":
        return (
          <SlackConnectDialog
            backend={connectFixture(state)}
            onClose={close}
            workspace={workspace}
          />
        );
      case "new-message":
        return <NewMessageForm onClose={close} />;
      case "create-channel":
        return (
          <CreateChannelDialog onClose={close} workspaceId={workspaceId} />
        );
      case "rename":
        return (
          <EditConversationDialog
            conversation={conversation}
            field="name"
            onClose={close}
          />
        );
      case "topic":
        return (
          <EditConversationDialog
            conversation={conversation}
            field="topic"
            onClose={close}
          />
        );
      case "description":
        return (
          <EditConversationDialog
            conversation={conversation}
            field="purpose"
            onClose={close}
          />
        );
      case "add-people":
        return <AddPeopleDialog conversation={conversation} onClose={close} />;
      case "leave":
        return (
          <ChannelConfirmDialog
            {...leaveCopy(conversation, provider)}
            onClose={close}
            onConfirm={run}
          />
        );
      case "archive":
        return (
          <ChannelConfirmDialog
            {...archiveCopy(conversation)}
            onClose={close}
            onConfirm={run}
          />
        );
      case "disconnect":
        return (
          <DisconnectWorkspaceDialog
            onClose={close}
            onConfirm={run}
            open={open}
            workspace={workspace}
          />
        );
      case "status":
        return <StatusDialog onClose={close} open={open} status={null} />;
      case "edit-profile":
        return member === undefined ? null : (
          <EditProfileDialog member={member} onClose={close} />
        );
      case "delete":
        return message === undefined ? null : (
          <DeleteMessageDialog
            message={message}
            onClose={close}
            onDelete={run}
          />
        );
      case "forward":
        return (
          <ForwardMessageDialog
            message={message ?? null}
            onClose={close}
            onForward={run}
          />
        );
      case "snippet":
        return (
          <SnippetDialog
            error={snippet.error}
            onClose={close}
            onShare={() => {
              setSnippet({ sharing: true, error: null });
              run().then(close, (error: Error) =>
                setSnippet({ sharing: false, error: error.message })
              );
            }}
            sharing={snippet.sharing}
          />
        );
      default:
        return scene satisfies never;
    }
  };
  return <DialogPresence value={open}>{dialog}</DialogPresence>;
}
