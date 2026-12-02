import type {
  ConversationAction,
  UpdateConversationRequest,
} from "@avazal/schema/chat/api/channels";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const channelRefreshKeys = (
  workspaceId: ChatWorkspaceId | null,
  action?: ConversationAction,
  conversationId?: ConversationId
): readonly QueryKey[] =>
  action === "join"
    ? [chatKeys.workspace(workspaceId)]
    : [
        chatKeys.conversation(workspaceId, conversationId),
        chatKeys.conversationMembers(workspaceId, conversationId),
        chatKeys.directory(workspaceId),
        chatKeys.messages(workspaceId, conversationId),
        chatKeys.sidebar(workspaceId),
        ...(action === "leave" ? [chatKeys.sent(workspaceId)] : []),
      ];

export const useChannelRefresh = (workspaceId: ChatWorkspaceId | null) => {
  const queryClient = useQueryClient();
  return (action?: ConversationAction, conversationId?: ConversationId) =>
    Promise.all(
      channelRefreshKeys(workspaceId, action, conversationId).map((queryKey) =>
        queryClient.invalidateQueries({ queryKey })
      )
    );
};

export function useChannelActions(workspaceId: ChatWorkspaceId) {
  const backend = useDirectoryBackend();
  const channelRefresh = useChannelRefresh(workspaceId);
  const refresh = () => channelRefresh();
  const create = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (body: { readonly name: string; readonly private: boolean }) =>
      backend.createChannel(workspaceId, body),
    onSuccess: refresh,
  });
  const update = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({
      body,
      conversationId,
    }: {
      readonly body: UpdateConversationRequest;
      readonly conversationId: ConversationId;
    }) => backend.updateConversation(conversationId, body),
    onSuccess: (_result, { conversationId }) =>
      channelRefresh(undefined, conversationId),
  });
  const act = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({
      action,
      conversationId,
    }: {
      readonly action: ConversationAction;
      readonly conversationId: ConversationId;
    }) => backend.actOnConversation(conversationId, action),
    onSuccess: (_result, { action, conversationId }) =>
      channelRefresh(action, conversationId),
  });
  const invite = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({
      conversationId,
      memberIds,
    }: {
      readonly conversationId: ConversationId;
      readonly memberIds: readonly ExternalId[];
    }) => backend.inviteMembers(conversationId, memberIds),
    onSuccess: (_result, { conversationId }) =>
      channelRefresh(undefined, conversationId),
  });
  const kick = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: ({
      conversationId,
      memberId,
    }: {
      readonly conversationId: ConversationId;
      readonly memberId: ExternalId;
    }) => backend.removeMember(conversationId, memberId),
    onSuccess: (_result, { conversationId }) =>
      channelRefresh(undefined, conversationId),
  });
  return {
    act: act.mutateAsync,
    create: create.mutateAsync,
    invite: invite.mutateAsync,
    kick: kick.mutateAsync,
    update: update.mutateAsync,
  };
}
