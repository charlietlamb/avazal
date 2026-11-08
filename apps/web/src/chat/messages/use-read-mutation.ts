import type {
  MessagePage,
  SidebarPage,
  ThreadPage,
} from "@avazal/schema/chat/api/read";
import type { ReadRequest } from "@avazal/schema/chat/api/realtime";
import type { ReadCursor } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { markRead } from "@/chat/api/chat-write-api";
import { chatKeys } from "@/chat/data/chat-keys";
import {
  cursorAt,
  unreadCount,
  unreadTarget,
  withReadCursor,
  withSidebarUnread,
} from "@/chat/messages/message-cache";
import { optimisticMutation } from "@/data/mutate";

export interface ReadTarget {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
  readonly threadRootId: ExternalId | null;
}

const isReply = (message: ChatMessage) =>
  message.thread !== null && message.thread.rootId !== message.id;

interface ReadVars {
  readonly body: ReadRequest;
  readonly cursor: ReadCursor | null;
  readonly unread: number;
}

export function useReadMutation(
  workspaceId: ChatWorkspaceId | null,
  me: ExternalId | null
) {
  const queryClient = useQueryClient();
  const messagesKey = (conversationId: ConversationId) =>
    chatKeys.messages(workspaceId, conversationId);
  const sidebarKey = chatKeys.sidebar(workspaceId);
  const readScope = ({ body }: ReadVars): readonly QueryKey[] => [
    messagesKey(body.conversationId),
    sidebarKey,
  ];
  const read = useMutation(
    optimisticMutation<ReadVars>(queryClient, {
      run: ({ body }) => markRead(body),
      scope: readScope,
      patch: ({ body, cursor, unread }) => {
        if (cursor === null) {
          return;
        }
        queryClient.setQueryData<MessagePage>(
          messagesKey(body.conversationId),
          (page) => page && withReadCursor(page, cursor)
        );
        queryClient.setQueryData<SidebarPage>(
          sidebarKey,
          (page) => page && withSidebarUnread(page, body.conversationId, unread)
        );
      },
    })
  );
  const threadList = (message: ChatMessage): readonly ChatMessage[] => {
    const rootId = message.thread?.rootId ?? null;
    const page =
      rootId === null
        ? undefined
        : queryClient.getQueryData<ThreadPage>(
            chatKeys.replies(workspaceId, message.conversationId, rootId)
          );
    return page === undefined ? [] : [page.root, ...page.replies];
  };

  const markUnread = (message: ChatMessage) => {
    if (isReply(message)) {
      const target = unreadTarget(threadList(message), message.id);
      const rootId = message.thread?.rootId;
      if (target !== null && rootId !== undefined) {
        read.mutate({
          body: {
            conversationId: message.conversationId,
            messageId: target.id,
            threadRootId: rootId,
            unread: true,
          },
          cursor: null,
          unread: 0,
        });
      }
      return;
    }
    const page = queryClient.getQueryData<MessagePage>(
      messagesKey(message.conversationId)
    );
    const target =
      page === undefined ? null : unreadTarget(page.messages, message.id);
    if (page === undefined || target === null) {
      return;
    }
    const cursor = cursorAt(target);
    read.mutate({
      body: {
        conversationId: message.conversationId,
        messageId: target.id,
        unread: true,
      },
      cursor,
      unread: unreadCount(page.messages, cursor, me),
    });
  };

  const sendRead = (vars: ReadVars) =>
    read.mutateAsync(vars).then(
      () => true,
      () => false
    );

  const markReadTo = ({
    conversationId,
    messageId,
    threadRootId,
  }: ReadTarget) => {
    if (threadRootId !== null) {
      return sendRead({
        body: { conversationId, messageId, threadRootId, unread: false },
        cursor: null,
        unread: 0,
      });
    }
    const message = queryClient
      .getQueryData<MessagePage>(messagesKey(conversationId))
      ?.messages.find((entry) => entry.id === messageId);
    return sendRead({
      body: { conversationId, messageId, unread: false },
      cursor:
        message === undefined
          ? { conversationId, messageId, at: new Date() }
          : cursorAt(message),
      unread: 0,
    });
  };

  return { markRead: markReadTo, markUnread };
}
