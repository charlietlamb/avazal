import {
  type MessagePage,
  type SidebarPage,
  THREADS_BATCH,
  type ThreadPage,
  type ThreadRef,
} from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { QueryClient } from "@tanstack/react-query";
import { Array as Arr } from "effect";
import { fetchThreadPages } from "@/chat/api/chat-api";
import { likeliestFirst } from "@/chat/channels/conversation-pages";
import { messagesQuery, repliesQuery } from "@/chat/data/chat-queries";
import { seedQuery } from "@/data/seed-query";
import { seedRefs } from "@/objects/ref-queries";

const THREADS_KEPT = 400;

type Root = MessagePage["messages"][number];

const latestReplyAt = ({ thread }: Root) =>
  thread?.latestReplyAt?.getTime() ?? 0;

const newestReplyAt = ({ replies, root }: ThreadPage) =>
  (replies.at(-1)?.sentAt ?? root.sentAt).getTime();

const refOf = ({ conversationId, id }: Root): ThreadRef => ({
  conversationId,
  rootId: id,
});

export const threadRoots = (page: MessagePage) =>
  page.messages
    .filter(
      ({ id, thread }) =>
        thread !== null && thread.rootId === id && thread.replyCount > 0
    )
    .toSorted((left, right) => latestReplyAt(right) - latestReplyAt(left));

export const threadsToLoad = (
  pages: readonly MessagePage[],
  cached: (ref: ThreadRef) => ThreadPage | undefined
): readonly ThreadRef[] =>
  pages
    .flatMap(threadRoots)
    .toSorted((left, right) => latestReplyAt(right) - latestReplyAt(left))
    .slice(0, THREADS_KEPT)
    .filter((root) => {
      const thread = cached(refOf(root));
      return thread === undefined || newestReplyAt(thread) < latestReplyAt(root);
    })
    .map(refOf);

export const syncThreads = async (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  sidebar: SidebarPage
) => {
  const optionsOf = ({ conversationId, rootId }: ThreadRef) =>
    repliesQuery(workspaceId, conversationId, rootId);
  const pages = likeliestFirst(sidebar).flatMap(
    ({ conversation }) =>
      queryClient.getQueryData(
        messagesQuery(workspaceId, conversation.id).queryKey
      ) ?? []
  );
  const wanted = threadsToLoad(pages, (ref) =>
    queryClient.getQueryData(optionsOf(ref).queryKey)
  );
  for (const batch of Arr.chunksOf(wanted, THREADS_BATCH)) {
    for (const thread of await fetchThreadPages(workspaceId, batch)) {
      seedQuery(
        queryClient,
        optionsOf(refOf(thread.root)),
        seedRefs(queryClient, thread, [thread.root, ...thread.replies])
      );
    }
  }
};
