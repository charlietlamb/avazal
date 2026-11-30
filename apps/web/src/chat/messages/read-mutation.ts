import type { MessagePage, SidebarPage } from "@avazal/schema/chat/api/read";
import type { ReadRequest } from "@avazal/schema/chat/api/realtime";
import type { ReadCursor } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { invalidateChat } from "@/chat/data/invalidate-chat";
import {
  withReadCursor,
  withSidebarUnread,
} from "@/chat/messages/message-cache";
import { optimisticMutation } from "@/data/mutate";
import { MISSING_INLINE } from "@/errors/error-policy";

export interface ReadVars {
  readonly body: ReadRequest;
  readonly cursor: ReadCursor | null;
  readonly unread: number;
}

export const readMutation = (
  client: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  run: (vars: ReadVars) => Promise<unknown>
) => {
  const sidebar = chatKeys.sidebar(workspaceId);
  const scope = ({ body }: ReadVars) => [
    chatKeys.messages(workspaceId, body.conversationId),
    sidebar,
    ...(body.threadRootId === undefined ? [] : [chatKeys.threads(workspaceId)]),
  ];
  const optimistic = optimisticMutation<ReadVars>(client, {
    meta: MISSING_INLINE,
    run,
    scope,
    settle: (vars) =>
      Promise.all(scope(vars).map((key) => invalidateChat(client, key))),
    patch: ({ body, cursor, unread }) => {
      if (cursor === null) {
        return;
      }
      client.setQueryData<MessagePage>(
        chatKeys.messages(workspaceId, body.conversationId),
        (page) => page && withReadCursor(page, cursor)
      );
      client.setQueryData<SidebarPage>(
        sidebar,
        (page) => page && withSidebarUnread(page, body.conversationId, unread)
      );
    },
  });
  return {
    ...optimistic,
    onMutate: (vars: ReadVars) =>
      vars.body.unread ? optimistic.onMutate(vars) : [],
  };
};
