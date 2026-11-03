import type { InboxPage } from "@avazal/schema/mail";
import type { ThreadDetail, ThreadRow } from "@avazal/schema/mail-ai";
import type { QueryClient } from "@tanstack/react-query";
import { INBOX_KEY, threadQuery } from "@/mail/mail-queries";

interface Sighting {
  readonly row: ThreadRow;
  readonly updatedAt: number;
}

const sightings = (
  queryClient: QueryClient,
  threadId: string
): readonly Sighting[] => {
  const cache = queryClient.getQueryCache();
  const pages = cache.findAll({ queryKey: INBOX_KEY }).flatMap((query) => {
    const row = (query.state.data as InboxPage | undefined)?.threads.find(
      (thread) => thread.id === threadId
    );
    return row ? [{ row, updatedAt: query.state.dataUpdatedAt }] : [];
  });
  const detail = cache.find<ThreadDetail>({
    queryKey: threadQuery(threadId).queryKey,
    exact: true,
  });
  return detail?.state.data
    ? [
        ...pages,
        {
          row: detail.state.data.thread,
          updatedAt: detail.state.dataUpdatedAt,
        },
      ]
    : pages;
};

export const freshestRow = (
  queryClient: QueryClient,
  threadId: string
): ThreadRow | null =>
  sightings(queryClient, threadId).reduce<Sighting | null>(
    (best, sighting) =>
      best === null || sighting.updatedAt >= best.updatedAt ? sighting : best,
    null
  )?.row ?? null;
