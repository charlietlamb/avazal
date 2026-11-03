import type {
  ConversationAction,
  UpdateConversationRequest,
} from "@avazal/schema/chat-channels-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/chat-keys";
import { useDirectoryBackend } from "@/chat/directory-backend";

export function useChannelActions(workspaceId: ChatWorkspaceId) {
  const backend = useDirectoryBackend();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      [
        chatKeys.conversation(workspaceId),
        chatKeys.conversationMembers(workspaceId),
        chatKeys.directory(workspaceId),
        chatKeys.messages(workspaceId),
        chatKeys.sidebar(workspaceId),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    );
  const create = useMutation({
    mutationFn: (body: { readonly name: string; readonly private: boolean }) =>
      backend.createChannel(workspaceId, body),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({
      body,
      conversationId,
    }: {
      readonly body: UpdateConversationRequest;
      readonly conversationId: ConversationId;
    }) => backend.updateConversation(conversationId, body),
    onSuccess: refresh,
  });
  const act = useMutation({
    mutationFn: ({
      action,
      conversationId,
    }: {
      readonly action: ConversationAction;
      readonly conversationId: ConversationId;
    }) => backend.actOnConversation(conversationId, action),
    onSuccess: refresh,
  });
  const invite = useMutation({
    mutationFn: ({
      conversationId,
      memberIds,
    }: {
      readonly conversationId: ConversationId;
      readonly memberIds: readonly ExternalId[];
    }) => backend.inviteMembers(conversationId, memberIds),
    onSuccess: refresh,
  });
  const kick = useMutation({
    mutationFn: ({
      conversationId,
      memberId,
    }: {
      readonly conversationId: ConversationId;
      readonly memberId: ExternalId;
    }) => backend.removeMember(conversationId, memberId),
    onSuccess: refresh,
  });
  return {
    act: act.mutateAsync,
    create: create.mutateAsync,
    invite: invite.mutateAsync,
    kick: kick.mutateAsync,
    update: update.mutateAsync,
  };
}
