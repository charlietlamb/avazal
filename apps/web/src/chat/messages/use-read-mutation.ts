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
import { MarkThreadRead } from "@avazal/schema/desktop/slack/slack-personal-requests";
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";
import { markRead } from "@/chat/api/chat-write-api";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { cachedConversation } from "@/chat/data/cached-chat";
import { chatKeys } from "@/chat/data/chat-keys";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import {
  cursorAt,
  unreadCount,
  unreadTarget,
  withReadCursor,
  withSidebarUnread,
} from "@/chat/messages/message-cache";
import { optimisticMutation } from "@/data/mutate";
import { askSlack } from "@/lib/desktop/ask-slack";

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
  const session = useSlackSession();
  /* OAuth can't move Slack's thread read cursor, so the desktop session mirrors it; a miss only leaves Slack's own badge. */
  const mirrorThreadRead = ({ body }: ReadVars) => {
    const rootId = body.threadRootId;
    const channel = cachedConversation(
      queryClient,
      workspaceId,
      body.conversationId
    )?.externalId;
    if (
      session === null ||
      body.unread ||
      rootId === undefined ||
      channel === undefined
    ) {
      return;
    }
    askSlack(
      session.call,
      new MarkThreadRead({
        workspaceId: session.workspaceId,
        conversationId: channel,
        rootId,
        messageId: body.messageId,
      })
    ).catch(() => undefined);
  };
  const messagesKey = (conversationId: ConversationId) =>
    chatKeys.messages(workspaceId, conversationId);
  const sidebarKey = chatKeys.sidebar(workspaceId);
  const readScope = ({ body }: ReadVars): readonly QueryKey[] => [
    messagesKey(body.conversationId),
    sidebarKey,
    ...(body.threadRootId === undefined ? [] : [chatKeys.threads(workspaceId)]),
  ];
  const { mutate, mutateAsync } = useMutation(
    optimisticMutation<ReadVars>(queryClient, {
      run: (vars) =>
        markRead(vars.body).then((result) => {
          mirrorThreadRead(vars);
          return result;
        }),
      scope: readScope,
      settle: (vars) =>
        Promise.all(
          readScope(vars).map((key) => invalidateChat(queryClient, key))
        ),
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
  return useMemo(() => {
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
          mutate({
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
        chatKeys.messages(workspaceId, message.conversationId)
      );
      const target =
        page === undefined ? null : unreadTarget(page.messages, message.id);
      if (page === undefined || target === null) {
        return;
      }
      const cursor = cursorAt(target);
      mutate({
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
      mutateAsync(vars).then(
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
      const messages =
        queryClient.getQueryData<MessagePage>(
          chatKeys.messages(workspaceId, conversationId)
        )?.messages ?? [];
      const message = messages.find((entry) => entry.id === messageId);
      const cursor =
        message === undefined
          ? { conversationId, messageId, at: new Date() }
          : cursorAt(message);
      return sendRead({
        body: { conversationId, messageId, unread: false },
        cursor,
        unread: unreadCount(messages, cursor, me),
      });
    };

    return { markRead: markReadTo, markUnread };
  }, [me, mutate, mutateAsync, queryClient, workspaceId]);
}
