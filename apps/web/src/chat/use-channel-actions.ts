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
import { workspaceKey } from "@/chat/chat-queries";
import { useDirectoryBackend } from "@/chat/directory-backend";

const CHANNEL_VIEWS: ReadonlySet<unknown> = new Set([
  "conversation",
  "conversation-members",
  "directory",
  "members",
  "messages",
  "sidebar",
]);

export function useChannelActions(workspaceId: ChatWorkspaceId) {
  const backend = useDirectoryBackend();
  const queryClient = useQueryClient();
  const scope = workspaceKey(workspaceId);
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: scope,
      predicate: (query) => CHANNEL_VIEWS.has(query.queryKey[scope.length]),
    });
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
