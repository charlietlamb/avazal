import { THREAD_DETAILS_LIMIT } from "@avazal/schema/inbox-api";
import type { ThreadDetail } from "@avazal/schema/mail-ai";
import type { QueryClient } from "@tanstack/react-query";
import { fetchThreadDetails } from "@/mail/mail-api";
import { threadQuery } from "@/mail/mail-queries";

const IMAGES_PER_THREAD = 6;
const SAME_ORIGIN_IMAGE = /\ssrc=["'](\/v1\/mail\/[^"']+)["']/g;

const warming = new Set<string>();
const warmedImages = new Set<string>();

const imagesIn = (detail: ThreadDetail) =>
  detail.messages
    .flatMap((message) =>
      Array.from(message.html?.matchAll(SAME_ORIGIN_IMAGE) ?? [], ([, url]) =>
        url.replaceAll("&amp;", "&")
      )
    )
    .slice(0, IMAGES_PER_THREAD);

const warmImages = (detail: ThreadDetail) => {
  if (typeof Image === "undefined") {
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
    const details = await fetchThreadDetails(missing);
    for (const detail of details) {
      const { queryKey } = threadQuery(detail.thread.id);
      if (queryClient.getQueryData(queryKey) === undefined) {
        queryClient.setQueryData(queryKey, detail);
      }
      warmImages(detail);
    }
  } finally {
    for (const threadId of missing) {
      warming.delete(threadId);
    }
  }
};
