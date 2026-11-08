import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useState } from "react";
import {
  conversationSearch,
  useChatNavigate,
} from "@/chat/view/use-chat-navigate";
import { CreateChannelNameStep } from "@/components/chat/channels/create/create-channel-name-step";
import { AddPeopleDialog } from "@/components/chat/channels/members/add-people-dialog";

export function CreateChannelDialog({
  onClose,
  workspaceId,
}: {
  readonly onClose: () => void;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const navigate = useChatNavigate();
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
        navigate(conversationSearch(conversation.id));
      }}
      workspaceId={workspaceId}
    />
  );
}
