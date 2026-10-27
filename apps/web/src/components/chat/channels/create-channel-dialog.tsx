import type { Conversation } from "@avazal/schema/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { patchChatSearch } from "@/chat/chat-view";
import { AddPeopleDialog } from "@/components/chat/channels/add-people-dialog";
import { CreateChannelNameStep } from "@/components/chat/channels/create-channel-name-step";

export function CreateChannelDialog({
  onClose,
  workspaceId,
}: {
  readonly onClose: () => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const navigate = useNavigate();
  const [created, setCreated] = useState<Conversation | null>(null);
  if (created !== null) {
    return (
      <AddPeopleDialog
        cancelLabel="Skip for now"
        conversation={created}
        onClose={onClose}
        step="Step 2 of 2"
      />
    );
  }
  return (
    <CreateChannelNameStep
      onClose={onClose}
      onCreated={(conversation) => {
        setCreated(conversation);
        navigate({
          to: ".",
          search: patchChatSearch({
            kind: "conversation",
            conversationId: conversation.id,
            threadId: null,
          }),
        }).catch(() => undefined);
      }}
      workspaceId={workspaceId}
    />
  );
}
