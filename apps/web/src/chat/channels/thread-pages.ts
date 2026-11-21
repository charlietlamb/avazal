import {
  type MessagePage,
  THREADS_BATCH,
  type ThreadPage,
  type ThreadRef,
} from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { QueryClient } from "@tanstack/react-query";
import { Array as Arr } from "effect";
import { fetchThreadPages } from "@/chat/api/chat-api";
import {
  messagesQuery,
  repliesQuery,
  threadsQuery,
} from "@/chat/data/chat-queries";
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

const isRoot = ({ id, thread }: Root) =>
  thread !== null && thread.rootId === id && thread.replyCount > 0;

export const threadsToLoad = (
  roots: readonly Root[],
  cached: (ref: ThreadRef) => ThreadPage | undefined
): readonly ThreadRef[] =>
  Arr.dedupeWith(
    roots.filter(isRoot),
    (left, right) =>
      left.id === right.id && left.conversationId === right.conversationId
  )
    .toSorted((left, right) => latestReplyAt(right) - latestReplyAt(left))
    .slice(0, THREADS_KEPT)
    .filter((root) => {
      const thread = cached(refOf(root));
      return (
        thread === undefined ||
        (!thread.missingReplies && newestReplyAt(thread) < latestReplyAt(root))
      );
    })
    .map(refOf);

export const syncThreads = async (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  conversationIds: readonly ConversationId[]
) => {
  const optionsOf = ({ conversationId, rootId }: ThreadRef) =>
    repliesQuery(workspaceId, conversationId, rootId);
  const followed =
    queryClient.getQueryData(threadsQuery(workspaceId).queryKey)?.threads ?? [];
  const roots = [
    ...followed.map(({ root }) => root),
    ...conversationIds.flatMap(
      (conversationId) =>
        queryClient.getQueryData(
          messagesQuery(workspaceId, conversationId).queryKey
        )?.messages ?? []
    ),
  ];
  const wanted = threadsToLoad(roots, (ref) => {
    const state = queryClient.getQueryState(optionsOf(ref).queryKey);
    return state?.isInvalidated && state.fetchStatus === "idle"
      ? undefined
      : state?.data;
  });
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
