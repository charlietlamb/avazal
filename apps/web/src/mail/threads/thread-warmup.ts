import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { THREAD_DETAILS_LIMIT } from "@avazal/schema/mail/api/inbox";
import type { QueryClient } from "@tanstack/react-query";
import { seedQuery } from "@/data/seed-query";
import { hasStatus } from "@/lib/network/api";
import { fetchThreadDetails } from "@/mail/api/mail-api";
import { threadQuery } from "@/mail/data/mail-queries";

const IMAGES_PER_THREAD = 6;
const UNBATCHED_THREADS = 3;
const SAME_ORIGIN_IMAGE = /\ssrc=["'](\/v1\/mail\/[^"']+)["']/g;

const warming = new Set<string>();
const warmedImages = new Set<string>();
let batched = true;

const imagesIn = (detail: ThreadDetail) =>
  detail.messages
    .flatMap((message) =>
      Array.from(message.html?.matchAll(SAME_ORIGIN_IMAGE) ?? [], ([, url]) =>
        url.replaceAll("&amp;", "&")
      )
    )
    .slice(0, IMAGES_PER_THREAD);

const warmImages = (detail: ThreadDetail) => {
  if (typeof Image === "undefined" || detail.thread.unread) {
    return;
  }
  for (const source of imagesIn(detail)) {
    if (warmedImages.has(source)) {
      continue;
    }
    warmedImages.add(source);
    const image = new Image();
    image.fetchPriority = "low";
    image.decoding = "async";
    image.onerror = () => warmedImages.delete(source);
    image.src = source;
  }
};

const needsWarming = (queryClient: QueryClient, threadId: string) =>
  !warming.has(threadId) &&
  queryClient.getQueryState(threadQuery(threadId).queryKey)?.data === undefined;

/* An API without the batch endpoint still gets the first few threads warmed, one request each. */
const fetchOneByOne = (
  queryClient: QueryClient,
  threadIds: readonly string[]
) =>
  Promise.all(
    threadIds
      .slice(0, UNBATCHED_THREADS)
      .map((threadId) => queryClient.fetchQuery(threadQuery(threadId)))
  );

/* Loads thread bodies a reader is likely to open next in one request, so opening them paints from cache. */
export const warmThreads = async (
  queryClient: QueryClient,
  threadIds: readonly string[]
) => {
  const missing = threadIds
    .filter((threadId) => needsWarming(queryClient, threadId))
    .slice(0, THREAD_DETAILS_LIMIT);
  if (missing.length === 0) {
    return;
  }
  for (const threadId of missing) {
    warming.add(threadId);
  }
  try {
    const details = await (batched
      ? fetchThreadDetails(missing)
      : fetchOneByOne(queryClient, missing));
    for (const detail of details) {
      const query = threadQuery(detail.thread.id);
      if (queryClient.getQueryData(query.queryKey) === undefined) {
        seedQuery(queryClient, query, detail);
      }
      warmImages(detail);
    }
  } catch (error) {
    if (!hasStatus(error, 404)) {
      throw error;
    }
    batched = false;
    await fetchOneByOne(queryClient, missing);
  } finally {
    for (const threadId of missing) {
      warming.delete(threadId);
    }
  }
};
