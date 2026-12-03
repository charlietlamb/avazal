import type { MessageActionRequest } from "@avazal/schema/chat/api/write";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import {
  mutationOptions,
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";
import {
  deleteMessage,
  editMessage,
  forwardMessage,
  runMessageAction,
  setPinned,
  setReaction,
} from "@/chat/api/chat-write-api";
import {
  fetchConversationLink,
  fetchPermalink,
} from "@/chat/api/provider-link-api";
import { openExternal } from "@/chat/connect/provider-links";
import { chatKeys } from "@/chat/data/chat-keys";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import {
  edited,
  type MessageUpdate,
  messageScope,
  patchCachedMessage,
  pinnedAs,
  reacted,
  tombstoned,
} from "@/chat/messages/message-cache";
import { messageKeyOf } from "@/chat/messages/message-key";
import {
  type ReadTarget,
  useReadMutation,
} from "@/chat/messages/use-read-mutation";
import { copyWithNotice } from "@/components/chat/feedback/chat-toasts";
import { useServiceName } from "@/components/chat/shell/chat-context";
import { optimisticMutation } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";

export interface MessageActions {
  readonly copyLink: (message: ChatMessage) => void;
  readonly copyText: (message: ChatMessage) => void;
  readonly edit: (message: ChatMessage, content: RichText) => Promise<unknown>;
  readonly forward: (
    message: ChatMessage,
    target: ConversationId,
    note: RichText | null
  ) => Promise<unknown>;
  readonly markRead: (target: ReadTarget) => Promise<boolean>;
  readonly markUnread: (message: ChatMessage) => void;
  readonly openInProvider: (message: ChatMessage) => void;
  readonly pin: (message: ChatMessage, pinned: boolean) => void;
  readonly react: (message: ChatMessage, emoji: string, on: boolean) => void;
  readonly remove: (message: ChatMessage) => void | Promise<void>;
  readonly runAction: (
    message: ChatMessage,
    action: MessageActionRequest
  ) => Promise<unknown>;
}

export const forwardMessageMutation = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  run: typeof forwardMessage = forwardMessage
) =>
  mutationOptions({
    mutationFn: ({
      message,
      note,
      target,
    }: {
      readonly message: ChatMessage;
      readonly note: RichText | null;
      readonly target: ConversationId;
    }) => run(message.conversationId, message.id, target, note),
    onSettled: (_data, _error, { target }) =>
      Promise.all([
        invalidateChat(queryClient, chatKeys.messages(workspaceId, target)),
        invalidateChat(queryClient, chatKeys.sidebar(workspaceId)),
        invalidateChat(queryClient, chatKeys.sent(workspaceId)),
      ]),
  });

export function useMessageMutations(
  workspaceId: ChatWorkspaceId | null,
  me: ExternalId | null
): MessageActions {
  const queryClient = useQueryClient();
  const service = useServiceName();
  const { markRead, markUnread } = useReadMutation(workspaceId, me);
  const scopeOf = (message: ChatMessage) =>
    messageScope(workspaceId, message.conversationId);
  const patchMessage = (message: ChatMessage, update: MessageUpdate) =>
    patchCachedMessage(queryClient, workspaceId, messageKeyOf(message), update);

  const messageMutation = <Vars extends { readonly message: ChatMessage }>(
    run: (vars: Vars) => Promise<unknown>,
    update: (vars: Vars) => MessageUpdate | null
  ) =>
    optimisticMutation<Vars>(queryClient, {
      run,
      scope: ({ message }) => scopeOf(message),
      settle: ({ message }) =>
        Promise.all(
          scopeOf(message).map((key) => invalidateChat(queryClient, key))
        ),
      patch: (vars) => {
        const next = update(vars);
        if (next !== null) {
          patchMessage(vars.message, next);
        }
      },
    });

  const { mutate: react } = useMutation(
    messageMutation<{
      readonly message: ChatMessage;
      readonly emoji: string;
      readonly on: boolean;
    }>(
      ({ message, emoji, on }) =>
        setReaction(message.conversationId, message.id, emoji, on),
      ({ emoji, on }) => (me === null ? null : reacted(emoji, me, on))
    )
  );
  const { mutateAsync: edit } = useMutation(
    messageMutation<{
      readonly message: ChatMessage;
      readonly content: RichText;
    }>(
      ({ message, content }) =>
        editMessage(message.conversationId, message.id, content),
      ({ content }) => edited(content, new Date())
    )
  );
  const { mutateAsync: remove } = useMutation({
    ...messageMutation<{ readonly message: ChatMessage }>(
      ({ message }) => deleteMessage(message.conversationId, message.id),
      () => tombstoned(new Date())
    ),
    meta: INLINE_ERRORS,
  });
  const { mutate: pin } = useMutation(
    messageMutation<{
      readonly message: ChatMessage;
      readonly pinned: boolean;
    }>(
      ({ message, pinned }) =>
        setPinned(message.conversationId, message.id, pinned),
      ({ pinned }) => pinnedAs(pinned)
    )
  );
  const { mutateAsync: forward } = useMutation(
    forwardMessageMutation(queryClient, workspaceId)
  );
  const { mutateAsync: runAction } = useMutation({
    mutationFn: ({
      action: request,
      message,
    }: {
      readonly action: MessageActionRequest;
      readonly message: ChatMessage;
    }) => runMessageAction(message.conversationId, message.id, request),
    onSettled: (_data, _error, { message }) =>
      Promise.all(
        scopeOf(message).map((queryKey) =>
          invalidateChat(queryClient, queryKey)
        )
      ),
  });
  const { mutate: copyLink } = useMutation({
    mutationFn: async (message: ChatMessage) =>
      copyWithNotice(
        `chat-link:${message.id}`,
        "Link copied",
        await fetchPermalink(message.conversationId, message.id)
      ),
  });
  const { mutate: copyText } = useMutation({
    mutationFn: (message: ChatMessage) =>
      copyWithNotice(
        `chat-text:${message.id}`,
        "Text copied",
        plainText(message.content)
      ),
  });

  return useMemo(
    () => ({
      copyLink: (message) => copyLink(message),
      copyText: (message) => copyText(message),
      edit: (message, content) => edit({ message, content }),
      forward: (message, target, note) => forward({ message, note, target }),
      markRead,
      markUnread,
      openInProvider: (message) =>
        openExternal(
          () =>
            fetchConversationLink(message.conversationId, {
              message: message.id,
              ...(message.thread === null
                ? {}
                : { thread: message.thread.rootId }),
            }),
          service
        ),
      pin: (message, pinned) => pin({ message, pinned }),
      react: (message, emoji, on) => react({ message, emoji, on }),
      remove: (message) => remove({ message }).then(() => undefined),
      runAction: (message, request) => runAction({ action: request, message }),
    }),
    [
      copyLink,
      copyText,
      edit,
      forward,
      markRead,
      markUnread,
      pin,
      react,
      remove,
      runAction,
      service,
    ]
  );
}
