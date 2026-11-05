import { chatBoard } from "@avazal/chat-fixtures/chat-boards";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { useState } from "react";
import { AddPeopleDialog } from "@/components/chat/channels/add-people-dialog";
import { ChannelConfirmDialog } from "@/components/chat/channels/channel-confirm-dialog";
import { CreateChannelDialog } from "@/components/chat/channels/create-channel-dialog";
import { EditConversationDialog } from "@/components/chat/channels/edit-conversation-dialog";
import { SlackConnectDialog } from "@/components/chat/channels/slack-connect-dialog";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SnippetDialog } from "@/components/chat/composer/snippet-dialog";
import { DeleteMessageDialog } from "@/components/chat/delete-message-dialog";
import { ForwardMessageDialog } from "@/components/chat/forward-message-dialog";
import { NewMessageForm } from "@/components/chat/new-message/new-message-form";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { dialogResult } from "@/components/dev/chat-dialog-backend";
import type {
  DialogScene,
  DialogState,
} from "@/components/dev/chat-dialog-scenes";
import { fixtureConnection } from "@/components/dev/chat-fixture-board";
import { connectFixture } from "@/components/dev/connect-fixture";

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
  if (!open || conversation === undefined || workspaceId === null) {
    return null;
  }
  switch (scene) {
    case "slack-connect":
      return (
        <SlackConnectDialog
          backend={connectFixture(state)}
          onClose={close}
          workspace={
            fixtureConnection(
              chatBoard(new Date("2026-10-29T12:00:00Z")),
              "live"
            ).workspace
          }
        />
      );
    case "new-message":
      return <NewMessageForm onClose={close} />;
    case "create-channel":
      return <CreateChannelDialog onClose={close} workspaceId={workspaceId} />;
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
          confirmLabel="Leave channel"
          description="You'll need an invitation to rejoin this private channel."
          onClose={close}
          onConfirm={run}
          title="Leave #design?"
        />
      );
    case "archive":
      return (
        <ChannelConfirmDialog
          confirmLabel="Archive channel"
          description="Nobody will be able to post. You can still read and search it."
          onClose={close}
          onConfirm={run}
          title="Archive #design for everyone?"
        />
      );
    case "disconnect":
      return (
        <ChannelConfirmDialog
          confirmLabel="Disconnect"
          description="Avazal stops syncing Autumn and deletes its messages and files from Avazal. Slack is untouched."
          onClose={close}
          onConfirm={run}
          title="Disconnect Autumn?"
        />
      );
    case "status":
      return <StatusDialog onClose={close} open status={null} />;
    case "edit-profile":
      return member === undefined ? null : (
        <EditProfileDialog member={member} onClose={close} />
      );
    case "delete":
      return (
        <DeleteMessageDialog
          message={message ?? null}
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
          open
          sharing={snippet.sharing}
        />
      );
    default:
      return scene satisfies never;
  }
}
