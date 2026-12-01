import type { MessagePage, ThreadPage } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import type { Members } from "@/chat/directory/chat-directory";
import type { SearchCorpus } from "@/chat/search/local-search";

export const cachedCorpus = (
  client: QueryClient,
  workspaceId: ChatWorkspaceId,
  known: {
    readonly conversations: ReadonlyMap<string, Conversation>;
    readonly members: Members;
  }
): SearchCorpus => {
  const pages = client
    .getQueriesData<MessagePage>({ queryKey: chatKeys.messages(workspaceId) })
    .flatMap(([, page]) => page?.messages ?? []);
  const threads = client
    .getQueriesData<ThreadPage>({ queryKey: chatKeys.replies(workspaceId) })
    .flatMap(([, page]) =>
      page === undefined ? [] : [page.root, ...page.replies]
    );
  const messages = new Map<string, ChatMessage>(
    [...pages, ...threads].map((message) => [
      `${message.conversationId}:${message.id}`,
      message,
    ])
  );
  return {
    conversations: [...known.conversations.values()],
    members: [...known.members.values()],
    messages: [...messages.values()],
  };
};
